<?php

namespace App\DataModel;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use stdClass;

// The entries of a table, as Directus's items routes: read with `fields`, `filter`, `search`, `sort` and paging, and
// written one at a time or as a list, with the entries they link to. Every request holds the structure lock in
// shared mode and runs in one transaction, so a structure change cannot come between its parts and a write applies
// completely or not at all. Writes answer the entries as `fields` reads them. An entry key in a path is any primary
// key value; one the key's type cannot hold is no entry.
class EntriesController extends Controller
{
    private const MAX_ENTRIES = 1000;

    private const META = ['total_count', 'filter_count'];

    public function __construct(private readonly Structure $structure) {}

    public function index(Request $request, string $table): array
    {
        return $this->structure->read(function (Overview $overview) use ($request, $table) {
            $found = $this->find($overview, $table);
            $params = Validator::make($request->query(), [
                'limit' => ['sometimes', 'integer', 'between:0,'.self::MAX_ENTRIES],
                'offset' => ['sometimes', 'integer', 'between:0,2147483647', 'prohibits:page'],
                'page' => ['sometimes', 'integer', 'between:1,2147483647'],
            ])->validate();
            $meta = $this->meta($request->query('meta'));
            $query = new EntryQuery($overview);
            $tree = $query->fields($found, $request->query('fields'));
            $matching = DB::table("$found->physical as t0");
            $query->filter($matching, $found, $request->query('filter'));
            $query->search($matching, $found, $request->query('search'));

            $limit = (int) ($params['limit'] ?? 100);
            $page = (clone $matching)->limit($limit)->offset(isset($params['page']) ? ($params['page'] - 1) * $limit : (int) ($params['offset'] ?? 0));
            $query->sort($page, $found, $request->query('sort'));
            $answer = ['data' => (new EntryReader($overview))->read($tree, $page)];
            if ($meta !== []) {
                $answer['meta'] = array_filter([
                    'total_count' => in_array('total_count', $meta, true) ? DB::table($found->physical)->count() : null,
                    'filter_count' => in_array('filter_count', $meta, true) ? $matching->count() : null,
                ], fn ($count) => $count !== null);
            }

            return $answer;
        });
    }

    public function show(Request $request, string $table, string $id): array
    {
        return ['data' => $this->structure->read(function (Overview $overview) use ($request, $table, $id) {
            $found = $this->find($overview, $table);
            $tree = (new EntryQuery($overview))->fields($found, $request->query('fields'));

            return (new EntryReader($overview))->byKeys($tree, [$this->key($found, $id)])[0] ?? abort(404, 'There is no such entry.');
        })];
    }

    // One object, or a list of at most 1,000.
    public function store(Request $request, string $table): JsonResponse
    {
        $body = $this->body($request);
        $many = is_array($body);
        $this->count($many ? $body : [$body]);

        return response()->json(['data' => $this->structure->read(function (Overview $overview) use ($request, $table, $body, $many) {
            $found = $this->find($overview, $table);
            [$writer, $tree] = $this->writing($request, $overview, $found);
            $keys = $many ? array_map(fn ($entry, $index) => $writer->create($found, $entry, (string) $index), $body, array_keys($body)) : [$writer->create($found, $body, '')];
            $entries = (new EntryReader($overview))->byKeys($tree, $keys);

            return $many ? $entries : $entries[0];
        })], 201);
    }

    public function update(Request $request, string $table, string $id): array
    {
        return ['data' => $this->structure->read(function (Overview $overview) use ($request, $table, $id) {
            $found = $this->find($overview, $table);
            [$writer, $tree] = $this->writing($request, $overview, $found);
            $key = $this->key($found, $id);
            $writer->exists($found, $key) || abort(404, 'There is no such entry.');
            $writer->update($found, $key, $this->body($request), '');

            return (new EntryReader($overview))->byKeys($tree, [$key])[0];
        })];
    }

    // `{keys, data}`: the same changes to each; or a list of objects that each carry their key.
    public function updateMany(Request $request, string $table): array
    {
        $body = $this->body($request);

        return ['data' => $this->structure->read(function (Overview $overview) use ($request, $table, $body) {
            $found = $this->find($overview, $table);
            [$writer, $tree] = $this->writing($request, $overview, $found);
            $primaryKey = $found->primaryKey;
            if (is_array($body)) {
                $this->count($body);
                $keys = [];
                foreach ($body as $index => $entry) {
                    $keys[] = $key = $this->existing($writer, $found, $entry instanceof stdClass ? $entry->{$primaryKey} ?? null : null, "$index.$primaryKey");
                    $writer->update($found, $key, $entry, (string) $index);
                }
            } else {
                $body = (array) $body;
                $unknown = array_diff(array_keys($body), ['keys', 'data']);
                if ($unknown !== [] || ! isset($body['keys'], $body['data'])) {
                    Values::refuse($unknown === [] ? 'body' : (string) reset($unknown), 'Send {keys, data}, or a list of entries that each carry their key.');
                }
                $keys = $this->keys($writer, $found, $body['keys'], 'keys');
                foreach ($keys as $key) {
                    $writer->update($found, $key, $body['data'], 'data');
                }
            }

            return (new EntryReader($overview))->byKeys($tree, $keys);
        })];
    }

    public function destroy(string $table, string $id): Response
    {
        $this->structure->read(function (Overview $overview) use ($table, $id) {
            $found = $this->find($overview, $table);
            $writer = new EntryWriter($overview, null);
            $writer->writable($found);
            $key = $this->key($found, $id);
            $writer->exists($found, $key) || abort(404, 'There is no such entry.');
            $writer->delete($found, [$key], '');
        });

        return response()->noContent();
    }

    // A list of keys, or `{keys}`.
    public function destroyMany(Request $request, string $table): Response
    {
        $body = $this->body($request);
        $this->structure->read(function (Overview $overview) use ($table, $body) {
            $found = $this->find($overview, $table);
            $writer = new EntryWriter($overview, null);
            $writer->writable($found);
            $list = is_array($body);
            if (! $list && array_keys((array) $body) !== ['keys']) {
                Values::refuse('body', 'Send a list of keys, or {keys}.');
            }
            $writer->delete($found, $this->keys($writer, $found, $list ? $body : $body->keys, $list ? '' : 'keys'), '');
        });

        return response()->noContent();
    }

    // The JSON body with its objects kept as objects, so `{}` and `[]` stay apart, in a JSON field too. No body is `{}`.
    private function body(Request $request): mixed
    {
        $content = $request->getContent();
        if ($content === '') {
            return new stdClass;
        }

        return json_validate($content) ? json_decode($content) : Values::refuse('body', 'Send JSON.');
    }

    private function find(Overview $overview, string $table): Table
    {
        return $overview->table($table) ?? abort(404, 'There is no such table.');
    }

    // The writer for the user the request acts for, and what to answer with; a table the app owns refuses first.
    private function writing(Request $request, Overview $overview, Table $table): array
    {
        $writer = new EntryWriter($overview, $request->user()?->getAuthIdentifier());
        $writer->writable($table);

        return [$writer, (new EntryQuery($overview))->fields($table, $request->query('fields'))];
    }

    private function key(Table $table, string $id): mixed
    {
        return Values::key($table, $id) ?? abort(404, 'There is no such entry.');
    }

    // Keys of existing entries, 1 to 1,000 of them.
    private function keys(EntryWriter $writer, Table $table, mixed $keys, string $path): array
    {
        if (! is_array($keys) || ! array_is_list($keys) || $keys === []) {
            Values::refuse($path === '' ? 'body' : $path, 'Send a list of keys.');
        }
        $this->count($keys);

        return array_values(array_unique(array_map(fn ($key, $index) => $this->existing($writer, $table, $key, ltrim("$path.$index", '.')), $keys, array_keys($keys)), SORT_REGULAR));
    }

    private function existing(EntryWriter $writer, Table $table, mixed $key, string $path): mixed
    {
        $key = Values::key($table, $key);

        return $key !== null && $writer->exists($table, $key) ? $key : Values::refuse($path, "Send the key of an existing entry of {$table->table}.");
    }

    private function count(array $entries): void
    {
        if (count($entries) > self::MAX_ENTRIES) {
            Values::refuse('body', 'Send at most 1,000 entries at once.');
        }
    }

    /** @return list<string> */
    private function meta(mixed $meta): array
    {
        $asked = match (true) {
            $meta === null || $meta === '' => [],
            $meta === '*' => self::META,
            is_string($meta) => array_map('trim', explode(',', $meta)),
            default => Values::refuse('meta', 'Send total_count, filter_count or both.'),
        };

        return array_diff($asked, self::META) === [] ? $asked : Values::refuse('meta', 'Send total_count, filter_count or both.');
    }
}
