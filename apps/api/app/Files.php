<?php

namespace App;

use App\Jobs\IndexFile;
use App\Models\LibraryFile;
use App\Models\User;
use Aws\S3\Exception\S3Exception;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\HeaderUtils;
use ZipStream\CompressionMethod;
use ZipStream\ZipStream;

class Files extends Controller
{
    public const OPERATIONS = [
        ['upload_file', self::class, 'upload', '', 'filename! size! tags source', 'Save an original in the private Files library only when the user explicitly asks to upload or save it there. Chat attachments remain conversation-local until requested. PUT the original bytes as application/octet-stream to the returned upload_url with the upload_token as a Bearer token. The transfer returns the saved file and queues indexing.'],
        ['list_files', self::class, 'index', '', 'tag kind page', 'List your saved files, newest first, with tags, indexing status and download links. Files in the trash are left out. Follow next_page until null.'],
        ['get_file', self::class, 'show', 'file_id', '', 'Read one saved file by ID: its status, the entries it is linked to, the entry values that came from it and similar files.'],
        ['rename_file', self::class, 'update', 'file_id', 'name!', 'Rename one saved file. Keep its extension.'],
        ['set_file_tags', self::class, 'update', 'file_id', 'tags!', 'Replace the tags on one of your saved files.'],
        ['trash_files', self::class, 'trash', '', 'file_ids!', 'Move saved files to the trash, where lists, search and entries no longer show them. Only the user can delete them for good. Returns the files, whose IDs restore_files takes.'],
        ['restore_files', self::class, 'restore', '', 'file_ids!', 'Take files out of the trash with their tags and links.'],
        ['retry_file_index', self::class, 'retry', '', 'file_id!', 'Retry indexing a file whose indexing failed.'],
    ];

    public const MAX_BYTES = 50 * 1024 * 1024;

    public const TAG = ['string', 'max:50', 'not_regex:~[[:cntrl:]]~'];

    private const TAG_COUNT = 20;

    private const TAGS = ['array', 'list', 'max:'.self::TAG_COUNT];

    private const NAME = ['string', 'max:255', 'not_regex:~[/\\\\[:cntrl:]]|^\s*\.{1,2}\s*$~D'];

    private const CHOICE = ['file_ids' => ['required', 'array', 'list', 'max:200'], 'file_ids.*' => ['required', 'uuid', 'distinct:ignore_case']];

    private const PASSAGES = 50;

    // Which bot and chat a file or value came from: only the user's daemon may say so, never the model or a browser.
    public static function sourceRules(): array
    {
        if (Auth::getDefaultDriver() !== 'daemon') {
            return ['source' => 'missing'];
        }

        return ['source' => 'sometimes|array:bot_id,bot_name,conversation_id,conversation_title', 'source.bot_id' => 'required_with:source|string|max:255',
            'source.bot_name' => 'present_with:source|string|max:255', 'source.conversation_id' => ['required_with:source', 'max:255', fn ($name, $value, $fail) => is_string($value) || is_int($value) || $fail("Invalid $name.")],
            'source.conversation_title' => 'sometimes|nullable|string|max:255'];
    }

    public static function source(array $input): ?array
    {
        return isset($input['source']) ? ['conversation_id' => (string) $input['source']['conversation_id']] + $input['source'] : null;
    }

    public static function passage(object $row): array
    {
        return ['id' => (string) $row->id, 'ordinal' => $row->ordinal, 'text' => $row->text, 'heading' => $row->heading, 'page' => $row->page,
            'location' => json_decode($row->location)];
    }

    public function upload(Request $request): array
    {
        $input = $request->validate(['filename' => ['required', ...self::NAME], 'size' => ['required', 'integer', 'min:1', 'max:'.self::MAX_BYTES],
            'tags' => self::TAGS, 'tags.*' => ['required', ...self::TAG], ...self::sourceRules()]);
        $ticket = [
            'purpose' => 'files.upload', 'id' => (string) Str::uuid(), 'account' => $request->user()->getAuthIdentifier(),
            'owner' => LibraryFile::owner(), 'name' => $this->name($input['filename']), 'size' => (int) $input['size'],
            'tags' => $this->tags($input['tags'] ?? []), 'source' => self::source($input), 'expires' => now()->addMinutes(10)->timestamp,
        ];

        return ['upload_url' => rtrim(config('app.url'), '/').'/api/files/upload-content',
            'upload_token' => Crypt::encryptString(json_encode($ticket, JSON_THROW_ON_ERROR))];
    }

    public function receive(Request $request): array
    {
        try {
            $ticket = json_decode(Crypt::decryptString($request->bearerToken() ?? ''), true, flags: JSON_THROW_ON_ERROR);
        } catch (DecryptException|\JsonException) {
            abort(403);
        }
        abort_unless(is_array($ticket) && ($ticket['purpose'] ?? null) === 'files.upload' && isset($ticket['expires'], $ticket['owner'], $ticket['account'], $ticket['size'], $ticket['id'])
            && $ticket['expires'] >= time() && $ticket['size'] <= self::MAX_BYTES, 403);
        $account = User::findOrFail($ticket['account']);
        abort_unless(LibraryFile::owner($account) === $ticket['owner'], 403);
        $length = $request->header('Content-Length');
        abort_if($length !== null && (int) $length !== $ticket['size'], 422, 'File size differs from the requested upload.');
        $stream = $request->getContent(true);
        try {
            $size = 0;
            while (! feof($stream) && $size <= $ticket['size']) {
                $chunk = fread($stream, 1024 * 1024);
                abort_if($chunk === false || ($chunk === '' && ! feof($stream)), 400, 'Interrupted upload.');
                $size += strlen($chunk);
            }
            abort_unless($size === $ticket['size'], 422, 'File size differs from the requested upload.');
            rewind($stream);
            $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer(fread($stream, 8192));
            rewind($stream);
            $file = new LibraryFile(['id' => $ticket['id'], 'owner' => $ticket['owner'], 'name' => $ticket['name'], 'kind' => LibraryFile::kind($ticket['name'], $mime),
                'mime_type' => $mime, 'size' => $size, 'tags' => $ticket['tags'], 'status' => 'pending', 'source' => $ticket['source']]);

            return DB::transaction(function () use ($file, $account, $stream) {
                DB::statement('SELECT pg_advisory_xact_lock_shared(hashtextextended(?, 1))', [$file->owner]);
                $active = User::whereKey($account->getKey())->whereNull('disabled_at')->sharedLock()->first();
                abort_unless($active && LibraryFile::owner($active) === $file->owner, 403);
                DB::statement('SELECT pg_advisory_xact_lock(hashtextextended(?, 2))', [$file->id]);
                if ($saved = LibraryFile::find($file->id)) {
                    return LibraryFile::present([$saved])[0];
                }
                $file->save();
                IndexFile::dispatch($file->id);
                // A retry reuses the object key even if the database commit was interrupted.
                LibraryFile::disk()->put($file->objectKey(), $stream);

                return LibraryFile::present([$file->refresh()])[0];
            });
        } finally {
            fclose($stream);
        }
    }

    public function index(Request $request): array
    {
        $input = $request->validate(['tag' => self::TAG, 'kind' => [Rule::in(LibraryFile::KINDS)], 'trashed' => 'boolean', 'page' => 'integer|min:1|max:1000000', 'per_page' => 'integer|min:1|max:200']);
        $trashed = $request->boolean('trashed');
        $page = ($trashed ? LibraryFile::where('owner', LibraryFile::owner())->whereNotNull('trashed_at')->orderByDesc('trashed_at') : LibraryFile::active())
            ->when(isset($input['tag']), fn ($q) => $q->whereJsonContains('tags', $this->tags([$input['tag']])))
            ->when(isset($input['kind']), fn ($q) => $q->where('kind', $input['kind']))
            ->orderByDesc('created_at')->orderBy('id')->simplePaginate((int) ($input['per_page'] ?? 50), page: (int) ($input['page'] ?? 1));

        return ['data' => LibraryFile::present($page->items()), 'next_page' => $page->hasMorePages() ? $page->currentPage() + 1 : null];
    }

    public function summary(): array
    {
        $counts = LibraryFile::where('owner', LibraryFile::owner())->selectRaw("count(*) FILTER (WHERE trashed_at IS NULL) AS total,
            count(*) FILTER (WHERE trashed_at IS NULL AND status IN ('ready', 'partial')) AS searchable,
            count(*) FILTER (WHERE trashed_at IS NULL AND status = 'pending') AS reading,
            count(*) FILTER (WHERE trashed_at IS NULL AND status NOT IN ('ready', 'partial', 'pending')) AS unreadable,
            count(*) FILTER (WHERE trashed_at IS NOT NULL) AS trashed")->toBase()->first();
        $tags = LibraryFile::active()->crossJoin(DB::raw('jsonb_array_elements_text(tags) AS tag'))->selectRaw('tag, count(*) AS count')
            ->groupBy('tag')->orderByDesc('count')->orderBy('tag')->toBase()->get();

        return (array) $counts + ['tags' => $tags];
    }

    public function show(string $id): array
    {
        $file = LibraryFile::active()->findOrFail($id);
        $entries = LibraryFile::entries([$id])->orderBy('l.created_at')->orderBy('e.id')->get()
            ->map(fn ($row) => collect($row)->except('file_id', 'created_at'));
        $similar = app(FileIndex::class)->similar($file);

        return ['entries' => $entries] + LibraryFile::present([$file])[0] + [
            'value_sources' => ValueSources::current(fn ($q) => $q->where('s.file_id', $id)),
            'similar' => LibraryFile::present(LibraryFile::active()->whereKey($similar)->get()->sortBy(fn ($row) => array_search($row->id, $similar, true))),
        ];
    }

    public function passages(Request $request, string $id): array
    {
        $page = $request->validate(['page' => 'integer|min:1|max:1000000'])['page'] ?? 1;
        $file = LibraryFile::active()->findOrFail($id);
        $rows = DB::table('file_chunks')->where('file_id', $file->id)->orderBy('ordinal')->simplePaginate(self::PASSAGES, page: (int) $page);

        return ['data' => array_map(fn ($row) => self::passage($row) + ['marks' => FileSearch::marks(json_decode($row->boxes), [[0, mb_strlen($row->text)]])], $rows->items()), 'next_page' => $rows->hasMorePages() ? $rows->currentPage() + 1 : null];
    }

    public function update(Request $request, string $id): array
    {
        $input = $request->validate(['name' => ['sometimes', 'required', ...self::NAME], 'tags' => ['sometimes', 'present', ...self::TAGS], 'tags.*' => ['required', ...self::TAG]]);
        $file = LibraryFile::active()->findOrFail($id);
        $file->update((isset($input['name']) ? ['name' => $this->name($input['name'])] : []) + (isset($input['tags']) ? ['tags' => $this->tags($input['tags'])] : []));

        return LibraryFile::present([$file])[0];
    }

    public function bulk(Request $request): array
    {
        $input = $request->validate(['add_tags' => self::TAGS, 'add_tags.*' => ['required', ...self::TAG], 'remove_tags' => self::TAGS, 'remove_tags.*' => ['required', ...self::TAG]]);

        return DB::transaction(function () use ($request, $input) {
            $files = $this->chosen($request, LibraryFile::active());
            foreach ($files as $file) {
                $tags = array_values(array_unique([...array_diff($file->tags, $this->tags($input['remove_tags'] ?? [])), ...$this->tags($input['add_tags'] ?? [])]));
                abort_if(count($tags) > self::TAG_COUNT, 422, $file->name.' would have more than '.self::TAG_COUNT.' tags.');
                $file->update(['tags' => $tags]);
            }

            return ['data' => LibraryFile::present($files)];
        });
    }

    public function trash(Request $request): array
    {
        return DB::transaction(function () use ($request) {
            $files = $this->chosen($request, LibraryFile::where('owner', LibraryFile::owner()));
            LibraryFile::whereKey($files->modelKeys())->whereNull('trashed_at')->update(['trashed_at' => DB::raw('now()')]);

            return ['data' => LibraryFile::present($files->toQuery()->orderBy('id')->get())];
        });
    }

    public function restore(Request $request): array
    {
        return DB::transaction(function () use ($request) {
            $files = $this->chosen($request, LibraryFile::where('owner', LibraryFile::owner()));
            foreach ($files as $file) {
                // An index job skips a file in the trash.
                if ($file->trashed_at && $file->status === 'pending') {
                    IndexFile::dispatch($file->id);
                }
                $file->update(['trashed_at' => null]);
            }

            return ['data' => LibraryFile::present($files)];
        });
    }

    public function destroy(Request $request)
    {
        $request->validate(self::CHOICE);
        // A file already gone is no error. The rest is locked against its index job until its rows are gone.
        $files = fn () => LibraryFile::where('owner', LibraryFile::owner())->whereKey($request->input('file_ids'))->orderBy('id')->lockForUpdate()->get();
        DB::transaction(function () use ($files) {
            $chosen = $files();
            abort_if($chosen->contains('trashed_at', null), 409, 'Only files in the trash can be deleted.');
            // Read again if it is restored after an interrupted deletion.
            LibraryFile::whereKey($chosen->modelKeys())->update(['status' => 'pending']);
        });
        DB::transaction(function () use ($files) {
            $chosen = $files();
            abort_if($chosen->contains('trashed_at', null), 409, 'Only files in the trash can be deleted.');
            app(FileIndex::class)->forget($chosen->modelKeys());
            foreach ($chosen as $file) {
                LibraryFile::disk()->deleteDirectory($file->pagesKey());
                LibraryFile::disk()->delete($file->objectKey());
            }
            LibraryFile::whereKey($chosen->modelKeys())->delete();
        }, 3);

        return response()->noContent();
    }

    public function retry(Request $request): array
    {
        $id = $request->validate(['file_id' => ['required', 'uuid']])['file_id'];

        return DB::transaction(function () use ($id) {
            $file = LibraryFile::active()->lockForUpdate()->findOrFail($id);
            if ($file->status === 'failed') {
                $file->update(['status' => 'pending']);
                IndexFile::dispatch($id);
            }

            return LibraryFile::present([$file])[0];
        });
    }

    public function content(Request $request, string $id)
    {
        $file = LibraryFile::active()->findOrFail($id);
        $inline = $request->boolean('inline') && $file->mime_type !== 'image/svg+xml' && preg_match('~^(?:(?:image|audio|video)/|application/pdf$)~D', $file->mime_type);
        // A name such as 🎉 leaves nothing.
        $fallback = preg_replace('~[%/\\\\]~', '', Str::ascii($file->name)) ?: 'file';

        return $this->stream($file->objectKey(), $request->header('Range'), $file->size, [
            'Content-Type' => $file->mime_type, 'Cache-Control' => 'private, no-store', 'Content-Security-Policy' => 'sandbox',
            'Content-Disposition' => HeaderUtils::makeDisposition($inline ? 'inline' : 'attachment', $file->name, $fallback),
        ]);
    }

    // Images of a file in the trash too, for its cover there. The browser asks again each time, so they show no more
    // once the file is deleted for good or the user logged out; an unchanged image answers 304 without its bytes.
    public function page(Request $request, string $id, string $number)
    {
        $file = LibraryFile::where('owner', LibraryFile::owner())->findOrFail($id);
        abort_unless(DB::table('file_pages')->where(['file_id' => $id, 'number' => $number])->exists(), 404);

        return $this->stream($file->pagesKey().'/'.$number.'.webp', null, null, ['Content-Type' => 'image/webp', 'Cache-Control' => 'private, no-cache'],
            $request->header('If-None-Match'));
    }

    private function stream(string $key, ?string $range, ?int $size, array $headers, ?string $etag = null)
    {
        $conditions = (preg_match('/^bytes=(?:\d{1,12}-\d{0,12}|-\d{1,12})$/D', $range ?? '') ? ['Range' => $range] : [])
            + ($etag === null ? [] : ['IfNoneMatch' => $etag]);
        try {
            $object = LibraryFile::disk()->getClient()->getObject(['Bucket' => config('files.disk.bucket'), 'Key' => $key, '@http' => ['stream' => true]] + $conditions);
        } catch (S3Exception $error) {
            return match ($error->getStatusCode()) {
                404 => abort(404), 416 => response('', 416, ['Content-Range' => "bytes */$size"]), default => throw $error,
            };
        }
        // The SDK answers a match with no body instead of an error; the browser keeps the ETag it holds.
        if ($object['@metadata']['statusCode'] === 304) {
            return response('', 304, ['Cache-Control' => $headers['Cache-Control']]);
        }
        $headers += ['Content-Length' => $object['ContentLength'], 'ETag' => $object['ETag'], 'X-Content-Type-Options' => 'nosniff']
            + ($size === null ? [] : ['Accept-Ranges' => 'bytes']) + ($object['ContentRange'] ? ['Content-Range' => $object['ContentRange']] : []);

        return response()->stream(function () use ($object) {
            set_time_limit(0);
            while (! $object['Body']->eof()) {
                echo $object['Body']->read(65536);
                flush();
            }
        }, $object['ContentRange'] ? 206 : 200, $headers);
    }

    public function download(Request $request)
    {
        $request->validate(['file_ids' => 'array|max:50']);
        $files = $this->chosen($request, LibraryFile::active());

        return response()->stream(function () use ($files) {
            set_time_limit(0);
            $zip = new ZipStream(outputStream: fopen('php://output', 'wb'), defaultCompressionMethod: CompressionMethod::STORE, sendHttpHeaders: false, flushOutput: true);
            $names = [];
            foreach ($files as $file) {
                $base = Str::beforeLast($file->name, '.');
                for ($name = $file->name, $n = 2; isset($names[mb_strtolower($name)]); $n++) {
                    $name = "$base ($n)".substr($file->name, strlen($base));
                }
                $names[mb_strtolower($name)] = true;
                $stream = LibraryFile::disk()->readStream($file->objectKey());
                $zip->addFileFromStream($name, $stream, lastModificationDateTime: $file->created_at, exactSize: $file->size);
                fclose($stream);
            }
            $zip->finish();
        }, 200, ['Content-Type' => 'application/zip', 'Content-Disposition' => 'attachment; filename="files.zip"',
            'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff', 'X-Accel-Buffering' => 'no']);
    }

    private function chosen(Request $request, Builder $files): Collection
    {
        $ids = $request->validate(self::CHOICE)['file_ids'];
        $chosen = $files->whereKey($ids)->orderBy('id')->lock('for no key update')->get();
        abort_unless($chosen->count() === count($ids), 404, 'Some of these files do not exist.');

        return $chosen;
    }

    private function name(string $name): string
    {
        return \Normalizer::normalize(trim($name)) ?: trim($name);
    }

    private function tags(array $tags): array
    {
        return array_values(array_unique(array_map(fn ($tag) => mb_strtolower(trim($tag)), $tags)));
    }
}
