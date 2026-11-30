<?php

namespace App;

use App\Models\LibraryFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\DB;

class FileIndex
{
    private const COLLECTION = '/collections/vinci_files_granite_v1';

    private function indexer()
    {
        return Http::baseUrl(config('files.indexer'))->connectTimeout(5)->timeout(125);
    }

    private function vectors()
    {
        return Http::baseUrl(config('files.qdrant'))->connectTimeout(5)->timeout(30);
    }

    private function embed(array $texts, string $kind): array
    {
        $result = $this->indexer()->post('/v1/embed', ['profile' => 'granite', 'kind' => $kind, 'texts' => $texts])->throw()->json();
        throw_unless($result['fingerprint'] === '7e00ce68a592ecd522f0e342ef7657cbe94084162ed61d32d9162e5d48274212'
            && $result['dimensions'] === 384 && count($result['vectors']) === count($texts), \RuntimeException::class, 'Embedding profile mismatch.');
        return $result['vectors'];
    }

    public function purge(string $owner): void
    {
        $client = $this->vectors();
        $collection = $client->get(self::COLLECTION);
        if (!$collection->notFound()) {
            $collection->throw();
            $client->post(self::COLLECTION.'/points/delete?wait=true', ['filter' => [
                'must' => [['key' => 'owner', 'match' => ['value' => $owner]]],
            ]])->throw();
        }
    }

    public function prepare(LibraryFile $file): void
    {
        $source = LibraryFile::disk()->readStream($file->objectKey());
        try {
            $result = $this->indexer()->withHeaders(['X-File-Name' => rawurlencode($file->name), 'Content-Length' => $file->size])
                ->withBody($source, $file->mime_type)->post('/v1/prepare')->throw()->json();
        } finally {
            if (is_resource($source)) {
                fclose($source);
            }
        }

        $client = $this->vectors();
        if ($result['chunks'] && $client->get(self::COLLECTION)->notFound()) {
            $create = $client->put(self::COLLECTION, ['vectors' => ['size' => 384, 'distance' => 'Cosine']]);
            if ($create->status() !== 409) {
                $create->throw();
            }
        }
        foreach (array_chunk($result['chunks'], 8) as $batch) {
            $vectors = $this->embed(array_column($batch, 'embedding_text'), 'document');
            $points = [];
            foreach ($batch as $i => $chunk) {
                // Keep the same point ID if delivery is retried after a worker restart.
                $key = ['file_id' => $file->id, 'ordinal' => $chunk['ordinal']];
                DB::table('file_chunks')->updateOrInsert($key, ['text' => $chunk['text'], 'page' => $chunk['location']['page'] ?? null]);
                $points[] = ['id' => (int) DB::table('file_chunks')->where($key)->value('id'), 'vector' => $vectors[$i],
                    'payload' => ['owner' => $file->owner, 'file_id' => $file->id]];
            }
            $client->put(self::COLLECTION.'/points?wait=true', ['points' => $points])->throw();
        }
        $file->update(['status' => $result['status']]);
    }

    public function search(string $owner, string $query, string $mode, ?string $tag): array
    {
        $chunks = DB::table('file_chunks as c')->join('files as f', 'f.id', '=', 'c.file_id')
            ->where('f.owner', $owner)->whereIn('f.status', ['ready', 'partial'])
            ->when($tag !== null, fn ($q) => $q->whereJsonContains('f.tags', $tag))
            ->select('c.id', 'f.id as file_id', 'f.name', 'c.text', 'c.page');
        $files = LibraryFile::where('owner', $owner)
            ->when($tag !== null, fn ($q) => $q->whereJsonContains('tags', $tag));
        if ($mode === 'text') {
            $passages = $chunks->whereRaw('strpos(lower(c.text), lower(?)) > 0', [$query])
                ->orderBy('f.created_at', 'desc')->orderBy('c.ordinal')->limit(20)->get();
            $metadata = $files->where(function ($q) use ($query) {
                $q->whereRaw('strpos(lower(name), lower(?)) > 0', [$query])
                    ->orWhereJsonContains('tags', mb_strtolower(trim($query)));
            })->whereNotIn('id', $passages->pluck('file_id'))
                ->orderByDesc('created_at')->orderBy('id')->limit(20)
                ->get(['id as file_id', 'name', 'name as text', DB::raw('NULL as page')]);
            return $metadata->toBase()->concat($passages)->take(20)->all();
        }
        $eligible = $files->whereIn('status', ['ready', 'partial'])->pluck('id')->all();
        if (!$eligible) {
            return [];
        }
        $filter = [
            ['key' => 'owner', 'match' => ['value' => $owner]],
            ['key' => 'file_id', 'match' => ['any' => $eligible]],
        ];
        $hits = $this->vectors()->post(self::COLLECTION.'/points/query', [
            'query' => $this->embed([$query], 'query')[0], 'limit' => 20, 'filter' => ['must' => $filter],
        ])->throw()->json('result.points');
        $ids = array_column($hits, 'id');
        $matches = $chunks->whereIn('c.id', $ids)->get()->keyBy('id');
        return $matches->only($ids)->sortBy(fn ($row) => array_search($row->id, $ids))->values()->all();
    }
}
