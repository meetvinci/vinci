<?php

namespace App;

use App\Jobs\IndexFile;
use App\Models\LibraryFile;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Contracts\Encryption\DecryptException;
use App\Models\User;
use Illuminate\Support\Str;

class Files extends Controller
{
    public const OPERATIONS = [
        ['upload_file', self::class, 'upload', '', 'filename! size! tags', 'Save an original in the private Files library only when the user explicitly asks to upload or save it there. Chat attachments remain conversation-local until requested. PUT the original bytes as application/octet-stream to the returned upload_url with the upload_token as a Bearer token. The transfer returns the saved file and queues indexing.'],
        ['list_files', self::class, 'index', '', 'tag page', 'List your saved originals, tags, indexing status and authenticated download links.'],
        ['set_file_tags', self::class, 'tag', '', 'file_id! tags!', 'Replace the tags on one of your saved files.'],
        ['search_files', self::class, 'search', '', 'query! mode tag', 'Search your indexed files by meaning or literal passage. Results include the original download link and page number when available.'],
        ['retry_file_index', self::class, 'retry', '', 'file_id!', 'Retry indexing a file whose indexing failed.'],
    ];

    private const TAGS = ['tags' => ['array', 'list', 'max:20'], 'tags.*' => ['required', 'string', 'max:50']];
    public const MAX_BYTES = 50 * 1024 * 1024;

    // The provisioner publishes the same enabled email-to-workspace mapping used by the hub.
    private function owner(string $email): string
    {
        abort_unless(is_readable('/run/vinci-files/users.json'), 503, 'The Files library has not been provisioned.');
        $registry = json_decode(file_get_contents('/run/vinci-files/users.json'), true, flags: JSON_THROW_ON_ERROR);
        return $registry['enabled'][$email] ?? abort(403);
    }

    public function upload(Request $request): array
    {
        $input = $request->validate([
            'filename' => ['required', 'string', 'max:255', 'not_regex:~[/\\\\[:cntrl:]]~'],
            'size' => ['required', 'integer', 'min:1', 'max:'.self::MAX_BYTES],
            ...self::TAGS,
        ]);
        $ticket = [
            'purpose' => 'files.upload', 'id' => (string) Str::uuid(), 'account' => $request->user()->getAuthIdentifier(),
            'owner' => $this->owner($request->user()->email), 'name' => $input['filename'], 'size' => (int) $input['size'],
            'tags' => $this->tags($input['tags'] ?? []), 'expires' => now()->addMinutes(10)->timestamp,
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
        abort_unless($this->owner($account->email) === $ticket['owner'], 403);
        $length = $request->header('Content-Length');
        abort_if($length !== null && (int) $length !== $ticket['size'], 422, 'File size differs from the requested upload.');
        $stream = $request->getContent(true);
        try {
            $size = 0;
            while (!feof($stream) && $size <= $ticket['size']) {
                $chunk = fread($stream, 1024 * 1024);
                abort_if($chunk === false || ($chunk === '' && !feof($stream)), 400, 'Interrupted upload.');
                $size += strlen($chunk);
            }
            abort_unless($size === $ticket['size'], 422, 'File size differs from the requested upload.');
            rewind($stream);
            $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer(fread($stream, 8192));
            rewind($stream);
            $file = new LibraryFile(['id' => $ticket['id'], 'owner' => $ticket['owner'], 'name' => $ticket['name'],
                'mime_type' => $mime, 'size' => $size, 'tags' => $ticket['tags'], 'status' => 'pending']);
            return DB::transaction(function () use ($file, $account, $stream) {
                DB::statement('SELECT pg_advisory_xact_lock_shared(hashtextextended(?, 1))', [$file->owner]);
                $active = User::whereKey($account->getKey())->whereNull('disabled_at')->sharedLock()->first();
                abort_unless($active && $this->owner($active->email) === $file->owner, 403);
                DB::statement('SELECT pg_advisory_xact_lock(hashtextextended(?, 2))', [$file->id]);
                if ($saved = LibraryFile::find($file->id)) {
                    return $this->present($saved);
                }
                $file->save();
                IndexFile::dispatch($file->id)->onConnection('database')->onQueue('files');
                // A retry reuses the object key even if the database commit was interrupted.
                LibraryFile::disk()->put($file->objectKey(), $stream);
                return $this->present($file->refresh());
            });
        } finally {
            fclose($stream);
        }
    }

    public function index(Request $request): array
    {
        $input = $request->validate(['tag' => ['string', 'max:50'], 'page' => ['integer', 'min:1']]);
        $page = LibraryFile::where('owner', $this->owner($request->user()->email))
            ->when(isset($input['tag']), fn ($q) => $q->whereJsonContains('tags', mb_strtolower(trim($input['tag']))))
            ->orderByDesc('created_at')->orderBy('id')->simplePaginate(50, ['*'], 'page', $input['page'] ?? 1);
        return ['data' => array_map($this->present(...), $page->items()), 'next_page' => $page->hasMorePages() ? $page->currentPage() + 1 : null];
    }

    private function tags(array $tags): array
    {
        return array_values(array_unique(array_map(fn ($tag) => mb_strtolower(trim($tag)), $tags)));
    }

    private function present(LibraryFile $file): array
    {
        return $file->toArray() + ['download_url' => $this->downloadUrl($file->id)];
    }

    private function downloadUrl(string $id): string
    {
        return rtrim(config('app.url'), '/').'/api/files/'.$id.'/content';
    }

    public function tag(Request $request): array
    {
        $input = $request->validate(['file_id' => ['required', 'uuid'], ...self::TAGS, 'tags' => ['present', 'array', 'list', 'max:20']]);
        $file = LibraryFile::where('owner', $this->owner($request->user()->email))->findOrFail($input['file_id']);
        $file->update(['tags' => $this->tags($input['tags'])]);
        return $this->present($file);
    }

    public function retry(Request $request): array
    {
        $id = $request->validate(['file_id' => ['required', 'uuid']])['file_id'];
        return DB::transaction(function () use ($request, $id) {
            $file = LibraryFile::where('owner', $this->owner($request->user()->email))->lockForUpdate()->findOrFail($id);
            if ($file->status === 'failed') {
                $file->update(['status' => 'pending']);
                IndexFile::dispatch($id)->onConnection('database')->onQueue('files');
            }
            return $this->present($file);
        });
    }

    public function search(Request $request): array
    {
        $input = $request->validate(['query' => ['required', 'string', 'max:1000'], 'mode' => ['in:text,semantic'], 'tag' => ['string', 'max:50']]);
        $hits = app(FileIndex::class)->search($this->owner($request->user()->email), $input['query'], $input['mode'] ?? 'semantic',
            isset($input['tag']) ? mb_strtolower(trim($input['tag'])) : null);
        return array_map(fn ($hit) => ['file_id' => $hit->file_id, 'name' => $hit->name, 'text' => $hit->text,
            'page' => $hit->page, 'download_url' => $this->downloadUrl($hit->file_id)], $hits);
    }

    public function content(Request $request, string $id)
    {
        $file = LibraryFile::where('owner', $this->owner($request->user()->email))->findOrFail($id);
        return LibraryFile::disk()->download($file->objectKey(), $file->name, [
            'Content-Type' => $file->mime_type, 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
