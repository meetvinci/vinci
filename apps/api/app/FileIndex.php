<?php

namespace App;

use App\Models\LibraryFile;
use Closure;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Ramsey\Uuid\Uuid;

class FileIndex
{
    private const COLLECTION = '/collections/vinci_files_granite_v2';

    private const STATUSES = ['ready', 'partial', 'failed', 'unsupported', 'encrypted', 'empty'];

    // Seconds. Transcribing a recording takes the indexer up to 45 minutes.
    private const PREPARE_TIMEOUT = 2820;

    private const RENDER_TIMEOUT = 600;

    private const EMBED_TIMEOUT = 125;

    private const QUERY_TIMEOUT = 30;

    private const BUSY_WAITS = [2000, 10000, 30000, 60000];

    private const EMBED_BATCH = 8;

    private const CHUNK_BATCH = 32;

    // Qdrant takes 32 MB a request, and a vector is 8 KB of JSON.
    private const POINT_BATCH = 256;

    // A passage of more is a list of short lines, where a hit marks the whole passage.
    private const SENTENCES = 64;

    private const RENDERED = ['pdf', 'document', 'slides', 'image', 'video'];

    private const FRAMES = 40;

    private const PAGES_BYTES = 64 * 1024 * 1024;

    private const SIMILAR_FILES = 4;

    private const SIMILAR_PASSAGES = 16;

    private function indexer(int $timeout)
    {
        return Http::baseUrl(config('files.indexer'))->connectTimeout(5)->timeout($timeout);
    }

    private function vectors()
    {
        return Http::baseUrl(config('files.qdrant'))->connectTimeout(5)->timeout(30);
    }

    // A collection that does not exist yet holds nothing.
    private function query(string $path, array $body): array
    {
        $response = $this->vectors()->post(self::COLLECTION.$path, $body);

        return $response->notFound() ? [] : $response->throw()->json('result');
    }

    private function embed(array $texts, string $kind): array
    {
        $result = $this->indexer($kind === 'query' ? self::QUERY_TIMEOUT : self::EMBED_TIMEOUT)->retry($kind === 'query' ? [500] : self::BUSY_WAITS,
            when: fn ($error) => ! $error instanceof RequestException || $error->response->serverError())
            ->post('/v1/embed', ['profile' => 'granite', 'kind' => $kind, 'texts' => $texts])->throw()->json();
        throw_unless($result['fingerprint'] === '7e00ce68a592ecd522f0e342ef7657cbe94084162ed61d32d9162e5d48274212'
            && $result['dimensions'] === 384 && count($result['vectors']) === count($texts), \RuntimeException::class, 'Embedding profile mismatch.');

        return $result['vectors'];
    }

    private function send(LibraryFile $file, string $path, int $timeout, array $headers = [], array $options = []): Response
    {
        $source = LibraryFile::disk()->readStream($file->objectKey());
        try {
            return $this->indexer($timeout)->withHeaders(['X-File-Name' => rawurlencode($file->name), 'Content-Length' => $file->size] + $headers)
                ->withOptions($options)->withBody($source, $file->mime_type)->post($path);
        } finally {
            if (is_resource($source)) {
                fclose($source);
            }
        }
    }

    // False once the file is deleted for good. A deletion waits for a write under way, then finds all it wrote.
    private function whileKept(LibraryFile $file, Closure $write): bool
    {
        return DB::transaction(function () use ($file, $write) {
            if (! LibraryFile::whereKey($file->id)->lock('for key share')->first('id')) {
                return false;
            }
            $write();

            return true;
        });
    }

    private function delete(array $must): void
    {
        $response = $this->vectors()->post(self::COLLECTION.'/points/delete?wait=true', ['filter' => ['must' => $must]]);
        if (! $response->notFound()) {
            $response->throw();
        }
    }

    public function purge(string $owner): void
    {
        $this->delete([['key' => 'owner', 'match' => ['value' => $owner]]]);
    }

    public function forget(array $fileIds): void
    {
        $this->delete([['key' => 'file_id', 'match' => ['any' => $fileIds]]]);
    }

    private function createCollection(): void
    {
        if (! $this->vectors()->get(self::COLLECTION)->notFound()) {
            return;
        }
        $create = $this->vectors()->put(self::COLLECTION, ['vectors' => ['size' => 384, 'distance' => 'Cosine']]);
        if ($create->status() !== 409) {
            $create->throw();
        }
        foreach (['owner' => 'keyword', 'file_id' => 'keyword', 'type' => 'keyword', 'chunk_id' => 'integer'] as $field => $schema) {
            $this->vectors()->put(self::COLLECTION.'/index?wait=true', ['field_name' => $field, 'field_schema' => $schema])->throw();
        }
    }

    public function prepare(LibraryFile $file): void
    {
        $body = $this->send($file, '/v1/prepare', self::PREPARE_TIMEOUT)->throw()->body();
        $result = json_decode($body, true, flags: JSON_THROW_ON_ERROR);
        if (str_contains($body, '\u0000')) {
            // PostgreSQL stores no NUL. The replacement is one character too, so offsets stay.
            array_walk_recursive($result, fn (&$value) => $value = is_string($value) ? str_replace("\0", '�', $value) : $value);
        }
        throw_unless(in_array($result['status'], self::STATUSES, true), \RuntimeException::class, 'Unknown preparation status.');
        $this->createCollection();
        $kept = $this->whileKept($file, fn () => $this->forget([$file->id]));
        foreach (array_chunk($result['chunks'], self::CHUNK_BATCH) as $chunks) {
            $kept = $kept && $this->store($file, $chunks);
        }
        $kept && $this->render($file, $result) && $this->whileKept($file, function () use ($file, $result) {
            DB::table('file_chunks')->where('file_id', $file->id)->where('ordinal', '>=', count($result['chunks']))->delete();
            $file->update(array_intersect_key($result, array_flip(['status', 'notes', 'page_count', 'width', 'height', 'duration_ms'])));
        });
    }

    private function store(LibraryFile $file, array $chunks): bool
    {
        $points = [];
        foreach ($chunks as $i => $chunk) {
            $points[] = [$i, 'passage', [0, mb_strlen($chunk['text'])], $chunk['embedding_text']];
            $count = count($chunk['sentences']);
            foreach ($count > 1 && $count <= self::SENTENCES ? $chunk['sentences'] : [] as [$start, $end]) {
                $sentence = mb_substr($chunk['text'], $start, $end - $start);
                if (trim($sentence) !== '') {
                    $points[] = [$i, 'sentence', [$start, $end], $sentence];
                }
            }
        }
        $vectors = array_merge(...array_map(fn ($batch) => $this->embed(array_column($batch, 3), 'document'), array_chunk($points, self::EMBED_BATCH)));

        return $this->whileKept($file, function () use ($file, $chunks, $points, $vectors) {
            // Keep the same IDs if delivery is retried after a worker restart.
            DB::table('file_chunks')->upsert(array_map(fn ($chunk) => ['file_id' => $file->id, 'ordinal' => $chunk['ordinal'], 'text' => $chunk['text'],
                'page' => $chunk['location']['page'] ?? null, 'heading' => $chunk['heading'], 'location' => json_encode((object) $chunk['location'], JSON_THROW_ON_ERROR),
                'boxes' => json_encode($chunk['boxes'], JSON_THROW_ON_ERROR)], $chunks), ['file_id', 'ordinal']);
            $ids = DB::table('file_chunks')->where('file_id', $file->id)->whereIn('ordinal', array_column($chunks, 'ordinal'))->pluck('id', 'ordinal');
            $points = array_map(function ($point, $vector) use ($file, $chunks, $ids) {
                [$i, $type, [$start, $end]] = $point;
                $chunk = $ids[$chunks[$i]['ordinal']];

                return ['id' => $type === 'passage' ? $chunk : Uuid::uuid5(Uuid::NAMESPACE_OID, "$chunk:$start")->toString(), 'vector' => $vector,
                    'payload' => ['owner' => $file->owner, 'file_id' => $file->id, 'type' => $type, 'chunk_id' => $chunk, 'start' => $start, 'end' => $end]];
            }, $points, $vectors);
            foreach (array_chunk($points, self::POINT_BATCH) as $batch) {
                $this->vectors()->put(self::COLLECTION.'/points?wait=true', ['points' => $batch])->throw();
            }
        });
    }

    // Page images. Without them the file is still searchable, so a page that cannot be drawn fails nothing.
    private function render(LibraryFile $file, array $result): bool
    {
        if (! in_array($file->kind, self::RENDERED, true) || in_array($result['status'], ['encrypted', 'unsupported'], true)) {
            return $this->savePages($file);
        }
        $times = array_values(array_unique(array_filter(array_map(fn ($chunk) => $chunk['location']['time_start_ms'] ?? null, $result['chunks']), is_int(...))));
        $step = max(1, count($times) / self::FRAMES);
        $times = $file->kind === 'video' ? array_map(fn ($i) => $times[(int) ($i * $step)], array_keys(array_slice($times, 0, self::FRAMES))) : [];
        $path = sys_get_temp_dir().'/vinci-pages-'.Uuid::uuid4()->toString().'.zip';
        try {
            return $this->savePages($file, ...$this->pages($file, $path, $times));
        } finally {
            is_file($path) && unlink($path);
        }
    }

    private function pages(LibraryFile $file, string $path, array $times): array
    {
        try {
            // Each try sends the original from its start.
            retry(self::BUSY_WAITS, fn () => $this->send($file, '/v1/render', self::RENDER_TIMEOUT, $times ? ['X-Frame-Times' => implode(',', $times)] : [], ['sink' => $path])->throw(),
                when: fn ($error) => $error instanceof RequestException && $error->response->status() === 503);
            throw_if(filesize($path) > self::PAGES_BYTES, \UnexpectedValueException::class, 'Page images exceed their size bound.');
            $zip = new \PharData($path);
            $pages = json_decode($zip['manifest.json']->getContent(), true, flags: JSON_THROW_ON_ERROR)['pages'];
            foreach ($pages as $page) {
                throw_unless(is_int($page['number']) && isset($zip[$page['number'].'.webp']), \UnexpectedValueException::class, 'A page image is missing.');
            }

            return [$pages, $zip];
        } catch (HttpClientException|\UnexpectedValueException|\BadMethodCallException|\JsonException $error) {
            report($error);

            return [[]];
        }
    }

    private function savePages(LibraryFile $file, array $pages = [], ?\PharData $zip = null): bool
    {
        return $this->whileKept($file, function () use ($file, $zip, $pages) {
            $disk = LibraryFile::disk();
            $disk->deleteDirectory($file->pagesKey());
            DB::table('file_pages')->where('file_id', $file->id)->delete();
            foreach ($pages as $page) {
                $disk->put($file->pagesKey().'/'.$page['number'].'.webp', $zip[$page['number'].'.webp']->getContent());
                DB::table('file_pages')->insert(['file_id' => $file->id, 'number' => $page['number'], 'width' => $page['width'],
                    'height' => $page['height'], 'time_ms' => $page['time_ms'] ?? null]);
            }
            // A video's passage is on the frame taken nearest to its start.
            DB::update("UPDATE file_chunks c SET page = (SELECT p.number FROM file_pages p WHERE p.file_id = c.file_id AND p.time_ms IS NOT NULL
                ORDER BY abs(p.time_ms - (c.location->>'time_start_ms')::bigint), p.number LIMIT 1)
                WHERE c.file_id = ? AND c.location->>'time_start_ms' IS NOT NULL", [$file->id]);
        });
    }

    // Null when the text is too long for the model.
    public function queryVector(string $query): ?array
    {
        try {
            return $this->embed([$query], 'query')[0];
        } catch (RequestException $error) {
            return $error->response->status() === 422 ? null : throw $error;
        }
    }

    // The passages of these files nearest to the query: score by passage ID, nearest first.
    public function nearest(string $owner, array $vector, array $fileIds, int $limit): array
    {
        return $this->scores($vector, $limit, [['key' => 'owner', 'match' => ['value' => $owner]],
            ['key' => 'type', 'match' => ['value' => 'passage']], ['key' => 'file_id', 'match' => ['any' => $fileIds]]]);
    }

    public function passageScores(array $vector, array $chunkIds): array
    {
        return $this->scores($vector, count($chunkIds), [['has_id' => $chunkIds]]);
    }

    private function scores(array $vector, int $limit, array $must): array
    {
        return array_column($this->query('/points/query', ['query' => $vector, 'limit' => $limit, 'filter' => ['must' => $must]])['points'] ?? [], 'score', 'id');
    }

    // The nearest sentence of each passage that has several: [start, end] by passage ID.
    public function sentences(array $vector, array $chunkIds): array
    {
        $groups = $this->query('/points/query/groups', ['query' => $vector, 'limit' => count($chunkIds), 'group_by' => 'chunk_id', 'group_size' => 1,
            'with_payload' => ['start', 'end'],
            'filter' => ['must' => [['key' => 'type', 'match' => ['value' => 'sentence']], ['key' => 'chunk_id', 'match' => ['any' => $chunkIds]]]]])['groups'] ?? [];

        return array_column(array_map(fn ($group) => [$group['id'], [$group['hits'][0]['payload']['start'], $group['hits'][0]['payload']['end']]], $groups), 1, 0);
    }

    // IDs of other files about the same, nearest first. Empty while the vectors cannot be reached.
    public function similar(LibraryFile $file): array
    {
        $passages = DB::table('file_chunks')->where('file_id', $file->id)->orderBy('ordinal')->limit(self::SIMILAR_PASSAGES)->pluck('id');
        $others = LibraryFile::active()->whereIn('status', LibraryFile::READABLE)->whereKeyNot($file->id)->pluck('id');
        if (! in_array($file->status, LibraryFile::READABLE, true) || $passages->isEmpty() || $others->isEmpty()) {
            return [];
        }
        try {
            $groups = $this->query('/points/query/groups', ['query' => ['recommend' => ['positive' => $passages, 'strategy' => 'average_vector']],
                'limit' => self::SIMILAR_FILES, 'group_by' => 'file_id', 'group_size' => 1, 'score_threshold' => FileSearch::CLOSENESS['very_close'],
                'filter' => ['must' => [['key' => 'type', 'match' => ['value' => 'passage']], ['key' => 'file_id', 'match' => ['any' => $others]]]]])['groups'] ?? [];
        } catch (HttpClientException $error) {
            report($error);

            return [];
        }

        return array_column($groups, 'id');
    }
}
