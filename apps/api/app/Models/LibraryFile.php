<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Filesystem\FilesystemAdapter;

class LibraryFile extends Model
{
    use HasUuids;

    public const READABLE = ['ready', 'partial'];

    public const KINDS = ['pdf', 'document', 'slides', 'sheet', 'image', 'audio', 'video', 'email', 'web', 'text', 'data', 'archive', 'other'];

    private const EXTENSIONS = [
        'pdf' => 'pdf',
        'document' => 'doc docx docm dot dotx rtf odt pages',
        'slides' => 'ppt pptx pptm pps ppsx odp key',
        'sheet' => 'xls xlsx xlsm xlsb ods csv tsv numbers',
        'image' => 'jpg jpeg png gif webp tif tiff bmp heic heif avif svg',
        'audio' => 'mp3 m4a wav ogg oga opus flac aac weba',
        'video' => 'mp4 m4v mov webm mkv avi mpg mpeg ogv',
        'email' => 'eml msg',
        'web' => 'html htm xhtml mhtml',
        'text' => 'txt md markdown log',
        'data' => 'json jsonl ndjson xml yaml yml toml sql parquet',
        'archive' => 'zip tar gz tgz bz2 xz 7z rar',
    ];

    private const MIME_TYPES = [
        'application/pdf' => 'pdf', 'application/msword' => 'document', 'application/rtf' => 'document', 'text/rtf' => 'document',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'document', 'application/vnd.oasis.opendocument.text' => 'document',
        'application/vnd.ms-powerpoint' => 'slides', 'application/vnd.openxmlformats-officedocument.presentationml.presentation' => 'slides',
        'application/vnd.oasis.opendocument.presentation' => 'slides', 'application/vnd.ms-excel' => 'sheet', 'text/csv' => 'sheet',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => 'sheet', 'application/vnd.oasis.opendocument.spreadsheet' => 'sheet',
        'message/rfc822' => 'email', 'text/html' => 'web', 'application/json' => 'data', 'application/xml' => 'data', 'text/xml' => 'data',
        'application/zip' => 'archive', 'application/gzip' => 'archive', 'application/x-tar' => 'archive', 'application/x-7z-compressed' => 'archive',
    ];

    protected $table = 'files';
    public $timestamps = false;
    protected $guarded = [];
    protected $hidden = ['owner'];
    protected function casts(): array
    {
        return ['tags' => 'array', 'notes' => 'array', 'source' => 'array', 'trashed_at' => 'datetime', 'created_at' => 'datetime'];
    }

    // Files belong to the account's daemon, by its slug: only a person whose daemon is enabled has a library.
    public static function owner(?string $email = null): string
    {
        return Daemon::query()->where('is_enabled', true)->whereNull('removed_at')
            ->whereHas('user', fn ($query) => $query->where('email', $email ?? request()->user()->email))->value('slug') ?? abort(403);
    }

    // The signed-in person's files that are not in the trash.
    public static function active(): Builder
    {
        return self::where('owner', self::owner())->whereNull('trashed_at');
    }

    public static function kind(string $name, string $mime): string
    {
        $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        foreach (self::EXTENSIONS as $kind => $extensions) {
            if ($extension !== '' && in_array($extension, explode(' ', $extensions), true)) {
                return $kind;
            }
        }
        return self::MIME_TYPES[$mime] ?? match (explode('/', $mime)[0]) {
            'image' => 'image', 'audio' => 'audio', 'video' => 'video', 'text' => 'text', default => 'other',
        };
    }

    public static function present(iterable $files): array
    {
        $files = collect($files);
        $ids = $files->pluck('id')->all();
        $entries = DB::query()->fromSub(self::entries($ids)->selectRaw('row_number() OVER (PARTITION BY l.file_id ORDER BY l.created_at, e.id) AS position'), 'l')
            ->where('position', '<=', 3)->orderBy('position')->get()->groupBy('file_id');
        $covers = DB::table('file_pages')->distinct('file_id')->whereIn('file_id', $ids)->orderBy('file_id')->orderBy('number')->get()->keyBy('file_id');
        return $files->map(fn (self $file) => $file->toArray() + [
            'entries' => $entries->get($file->id, collect())->map(fn ($row) => ['entry_id' => $row->entry_id, 'name' => $row->name, 'table_label' => $row->table_label])->all(),
            'cover' => ($cover = $covers->get($file->id)) ? ['page' => $cover->number, 'width' => $cover->width, 'height' => $cover->height] : null,
            'download_url' => $file->downloadUrl(),
        ])->values()->all();
    }

    // Archived entries are hidden, as the entries API hides them.
    public static function entries(array $ids)
    {
        return DB::table('file_entries as l')->join('entries as e', 'e.id', '=', 'l.entry_id')->join('tables as t', 't.table_key', '=', 'e.table_key')
            ->whereNull('e.deleted_at')->whereIn('l.file_id', $ids)
            ->select('l.file_id', 'e.id as entry_id', 'e.name', 'e.table_key', 't.label as table_label', 't.icon', 'l.created_at');
    }

    public function downloadUrl(): string
    {
        return rtrim(config('app.url'), '/').'/api/files/'.$this->id.'/content';
    }

    public function objectKey(): string
    {
        return $this->owner.'/'.$this->id;
    }

    // Beside the original: the store cannot hold an object and a folder of one name.
    public function pagesKey(): string
    {
        return $this->owner.'/pages/'.$this->id;
    }

    public static function disk(): FilesystemAdapter
    {
        return Storage::build(config('files.disk'));
    }
}
