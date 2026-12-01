<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class Entries extends DataController
{
    private function present(Collection $rows): Collection
    {
        foreach ($rows->groupBy('table_key') as $tableKey => $entries) {
            $fields = Fields::definitions($tableKey);
            $ids = $entries->pluck('id')->all();
            $stored = EntryStorage::rows($tableKey, $fields)->whereIntegerInRaw('e.id', $ids)->get()->keyBy('id');
            foreach ($entries as $entry) {
                $entry->values = json_decode($stored[$entry->id]->values);
                $entry->related = (object) [];
            }
            foreach ($fields->where('kind', 'relation') as $field) {
                [$own, $other] = RelationValues::ends($field);
                $links = RelationValues::visible()->whereIntegerInRaw("r.$own", $ids)->where('r.label', $field->settings->label)
                    ->orderBy("r.$other")->get()->groupBy($own);
                foreach ($entries as $entry) {
                    $targets = $links->get($entry->id, collect())->pluck($other);
                    $entry->related->{$field->field_key} = $field->settings->many ? $targets->all() : $targets->first();
                }
            }
        }

        return $rows;
    }

    public function show(string $entry, bool $includeArchived = false)
    {
        $row = DB::table('entries')->where('id', $entry)->when(! $includeArchived, fn ($q) => $q->whereNull('deleted_at'))->firstOrFail();

        return $this->present(collect([$row]))->first();
    }

    public function readEntry(Request $request, string $entry)
    {
        $request->validate(['include_archived' => 'sometimes|boolean']);

        return $this->show($entry, $request->boolean('include_archived'));
    }

    public function upsert(Request $request)
    {
        $data = $request->validate(['table_key' => ['required', self::KEY]]);
        $tableKey = $data['table_key'];
        $match = (array) $this->objectInput($request, 'match');
        abort_unless(count($match) === 1, 422, 'Supply one unique field in match.');
        $key = array_key_first($match);
        $value = $match[$key];
        $field = Fields::definitions($tableKey)->get($key);
        abort_unless($field && $field->unique && $value !== null, 422, 'Match requires a non-null, declared unique field.');
        Fields::checkValue($field, $value);
        $props = $this->objectInput($request, 'values');
        abort_if(property_exists($props, $key) && $value !== $props->$key, 422, 'Match and values disagree.');
        $props->$key = $value;
        $columns = DB::table(EntryStorage::table($tableKey))->where(EntryStorage::column($key), '=', is_bool($value) ? (int) $value : $value);
        $id = $columns->value('entry_id');
        $payload = json_decode($request->getContent());
        unset($payload->match);
        $payload->values = $props;
        if ($id !== null) {
            abort_if(DB::table('entries')->where('id', $id)->whereNotNull('deleted_at')->exists(), 409, 'The match is archived. Restore it explicitly.');
            unset($payload->table_key);
        }
        $body = Request::create('/', 'POST', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($payload, JSON_THROW_ON_ERROR));
        if ($id !== null) {
            return ['outcome' => 'updated', 'entry' => $this->update($body, $id)];
        }

        return ['outcome' => 'created', 'entry' => $this->store($body)->getData()];
    }

    public function index(Request $request)
    {
        return $this->query($request);
    }

    public function query(Request $request)
    {
        $data = $request->validate([
            'table_key' => ['sometimes', self::KEY], 'page' => 'sometimes|integer|min:1',
            'name' => 'sometimes|required|string', 'name_mode' => 'sometimes|in:exact,contains',
            'state' => 'sometimes|in:active,archived,all', 'archived_after' => 'sometimes|date', 'archived_before' => 'sometimes|date',
            'comparisons' => 'sometimes|array|list|max:20', 'comparisons.*' => 'required|array:field_key,op,value',
            'comparisons.*.field_key' => ['required', self::KEY], 'comparisons.*.op' => 'required|in:lt,lte,gt,gte',
            'comparisons.*.value' => 'required',
            'sort' => ['sometimes', self::KEY], 'order' => 'sometimes|in:asc,desc',
            'related' => 'sometimes|required|array:entry_id,label,direction', 'related.entry_id' => 'required_with:related|integer|min:1',
            'related.label' => ['sometimes', self::KEY], 'related.direction' => 'sometimes|in:incoming,outgoing',
        ]);
        $sort = $data['sort'] ?? 'id';
        $filter = $this->objectInput($request, 'values');
        $systemSort = in_array($sort, ['id', 'name'], true);
        $query = DB::table('entries as e')->select('e.*');
        $sortField = null;
        if (isset($data['table_key'])) {
            $tableKey = $data['table_key'];
            $this->table($tableKey);
            $query->where('e.table_key', $tableKey);
            $fields = Fields::definitions($tableKey);
            $query->join(EntryStorage::table($tableKey).' as d', 'd.entry_id', '=', 'e.id');
            foreach ($filter as $key => $value) {
                $field = $fields->get($key);
                if (! $field || $field->kind === 'relation') {
                    $query->whereRaw('(e.values -> ?::text) = ?::jsonb', [$key, json_encode($value, JSON_THROW_ON_ERROR)]);
                } else {
                    EntryStorage::filter($query, $field, $value);
                }
            }
            $sortField = $fields->get($sort);
        } elseif ((array) $filter || ! $systemSort) {
            // A field key may have different kinds, or be an extra, across tables.
            $branches = null;
            $keys = [...array_keys((array) $filter), $sort];
            foreach (DB::table('tables')->pluck('table_key') as $tableKey) {
                $rows = EntryStorage::rows($tableKey, Fields::definitions($tableKey)->only($keys));
                $branches = $branches ? $branches->unionAll($rows) : $rows;
            }
            if ($branches) {
                $query = DB::query()->fromSub($branches, 'e');
            }
            foreach ($filter as $key => $value) {
                $query->whereRaw('(e.values -> ?::text) = ?::jsonb', [$key, json_encode($value, JSON_THROW_ON_ERROR)]);
            }
        }
        $state = $data['state'] ?? 'active';
        if ($state !== 'all') {
            $state === 'active' ? $query->whereNull('e.deleted_at') : $query->whereNotNull('e.deleted_at');
        }
        foreach (['archived_after' => '>=', 'archived_before' => '<'] as $key => $op) {
            if (isset($data[$key])) {
                $query->where('e.deleted_at', $op, $data[$key]);
            }
        }
        if (isset($data['name'])) {
            ($data['name_mode'] ?? 'exact') === 'exact' ? $query->where('e.name', $data['name'])
                : $query->whereRaw('strpos(lower(e.name), lower(?)) > 0', [$data['name']]);
        }
        foreach ($data['comparisons'] ?? [] as $comparison) {
            $field = isset($fields) ? $fields->get($comparison['field_key']) : null;
            abort_unless($field && in_array($field->kind, ['number', 'date', 'datetime'], true), 422, 'Comparisons require a table and a number, date or datetime field.');
            Fields::checkValue($field, $comparison['value']);
            $operators = ['lt' => '<', 'lte' => '<=', 'gt' => '>', 'gte' => '>='];
            $query->where('d.'.EntryStorage::column($field->field_key), $operators[$comparison['op']], $comparison['value']);
        }
        if (isset($data['related'])) {
            $related = $data['related'];
            $links = RelationValues::visible();
            if (isset($related['label'])) {
                $links->where('r.label', $related['label']);
            }
            $links->where(function ($pairs) use ($related) {
                foreach (['outgoing' => ['from_entry_id', 'to_entry_id'], 'incoming' => ['to_entry_id', 'from_entry_id']] as $direction => [$own, $other]) {
                    if (! isset($related['direction']) || $related['direction'] === $direction) {
                        $pairs->orWhere(fn ($pair) => $pair->whereColumn("r.$own", 'e.id')->where("r.$other", $related['entry_id']));
                    }
                }
            });
            $query->whereExists($links);
        }
        $order = $data['order'] ?? 'asc';
        if ($systemSort) {
            $query->orderBy("e.$sort", $order);
        } elseif ($sortField && $sortField->kind !== 'relation') {
            EntryStorage::sort($query, $sortField, $order);
        } else {
            $query->orderByRaw("(e.values -> ?::text) $order NULLS LAST", [$sort]);
        }
        $page = $query->orderBy('e.id')->simplePaginate(50, page: (int) ($data['page'] ?? 1));
        $page->setCollection($this->present($page->getCollection()));

        return $this->page($page);
    }

    public function store(Request $request)
    {
        $data = $request->validate(['table_key' => ['required', self::KEY], 'name' => 'required|string|max:255']);
        $this->table($data['table_key']);
        $id = DB::table('entries')->insertGetId($data + ['values' => '{}']);

        return response()->json($this->patch($request, $id, true), 201);
    }

    public function update(Request $request, string $entry)
    {
        $request->validate(['table_key' => 'missing']);

        return $this->patch($request, $entry);
    }

    private function patch(Request $request, int $id, bool $create = false)
    {
        $row = DB::table('entries')->where('id', $id)->whereNull('deleted_at')->firstOrFail();
        $data = $request->validate(['name' => 'sometimes|required|string|max:255']);
        $fields = Fields::definitions($row->table_key);
        $patch = $this->objectInput($request, 'values');
        $written = array_keys((array) $patch);
        EntryStorage::write($row->table_key, $id, $fields, $patch, $create);
        foreach ($patch as $key => $value) {
            abort_if($fields->get($key)?->kind === 'relation', 422, "Set $key through related.");
        }
        if ((array) $patch) {
            DB::update('UPDATE entries SET values = values || ?::jsonb WHERE id = ?', [json_encode($patch, JSON_THROW_ON_ERROR), $id]);
        }
        ValueSources::prune($row->table_key, $id, $written);
        if ($data) {
            DB::table('entries')->where('id', $id)->update($data);
        }
        $affected = [$id];
        foreach ($this->objectInput($request, 'related') as $key => $value) {
            $field = $fields->get($key);
            abort_unless($field?->kind === 'relation', 422, "Unknown relation field $key.");
            $affected = array_merge($affected, RelationValues::replace($id, $field, $value));
        }
        RelationValues::checkEntries($affected);

        return $this->show($id);
    }

    public function destroy(string $entry)
    {
        abort_unless(DB::table('entries')->where('id', $entry)->whereNull('deleted_at')->update(['deleted_at' => now()]), 404);

        return response()->noContent();
    }

    public function restore(string $entry)
    {
        abort_unless(DB::table('entries')->where('id', $entry)->update(['deleted_at' => null]), 404);

        return $this->show($entry);
    }
}
