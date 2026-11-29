<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class Entities extends KnowledgeController
{
    private function present(Collection $rows): Collection
    {
        foreach ($rows->groupBy('type') as $type => $entities) {
            $fields = EntityFields::definitions($type);
            $ids = $entities->pluck('id')->all();
            $stored = EntityStorage::rows($type, $fields)->whereIntegerInRaw('e.id', $ids)->get()->keyBy('id');
            foreach ($entities as $entity) {
                $entity->properties = json_decode($stored[$entity->id]->properties);
                $entity->related = (object) [];
            }
            foreach ($fields->where('kind', 'relation') as $field) {
                [$own, $other] = RelationValues::ends($field);
                $links = RelationValues::visible()->whereIntegerInRaw("r.$own", $ids)->where('r.label', $field->settings->label)
                    ->orderBy("r.$other")->get()->groupBy($own);
                foreach ($entities as $entity) {
                    $targets = $links->get($entity->id, collect())->pluck($other);
                    $entity->related->{$field->key} = $field->settings->many ? $targets->all() : $targets->first();
                }
            }
        }
        return $rows;
    }

    public function show(string $entity, bool $includeArchived = false)
    {
        $row = DB::table('entities')->where('id', $entity)->when(!$includeArchived, fn ($q) => $q->whereNull('deleted_at'))->firstOrFail();
        return $this->present(collect([$row]))->first();
    }

    public function readEntity(Request $request, string $entity)
    {
        $request->validate(['include_archived' => 'sometimes|boolean']);
        return $this->show($entity, $request->boolean('include_archived'));
    }

    public function upsert(Request $request)
    {
        $data = $request->validate(['type' => ['required', self::KEY]]);
        $type = $data['type'];
        $match = (array) $this->objectInput($request, 'match');
        abort_unless(count($match) === 1, 422, 'Supply one unique attribute in match.');
        $key = array_key_first($match);
        $value = $match[$key];
        $field = EntityFields::definitions($type)->get($key);
        abort_unless($field && $field->unique && $value !== null, 422, 'Match requires a non-null, declared unique attribute.');
        EntityFields::checkValue($field, $value);
        $props = $this->objectInput($request, 'properties');
        abort_if(property_exists($props, $key) && $props->$key !== $value, 422, 'Match and properties disagree.');
        $props->$key = $value;
        $columns = DB::table(EntityStorage::table($type))->where(EntityStorage::column($key), '=', is_bool($value) ? (int) $value : $value);
        $id = $columns->value('entity_id');
        $payload = json_decode($request->getContent());
        unset($payload->match);
        $payload->properties = $props;
        if ($id !== null) {
            abort_if(DB::table('entities')->where('id', $id)->whereNotNull('deleted_at')->exists(), 409, 'The match is archived. Restore it explicitly.');
            unset($payload->type);
        }
        $body = Request::create('/', 'POST', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($payload, JSON_THROW_ON_ERROR));
        if ($id !== null) {
            return ['outcome' => 'updated', 'entity' => $this->update($body, $id)];
        }
        return ['outcome' => 'created', 'entity' => $this->store($body)->getData()];
    }

    public function index(Request $request)
    {
        return $this->query($request);
    }

    public function query(Request $request)
    {
        $data = $request->validate([
            'type' => ['sometimes', self::KEY], 'page' => 'sometimes|integer|min:1',
            'name' => 'sometimes|required|string', 'name_mode' => 'sometimes|in:exact,contains',
            'state' => 'sometimes|in:active,archived,all', 'archived_after' => 'sometimes|date', 'archived_before' => 'sometimes|date',
            'comparisons' => 'sometimes|array|list|max:20', 'comparisons.*' => 'required|array:field,op,value',
            'comparisons.*.field' => ['required', self::KEY], 'comparisons.*.op' => 'required|in:lt,lte,gt,gte',
            'comparisons.*.value' => 'required',
            'sort' => ['sometimes', self::KEY], 'order' => 'sometimes|in:asc,desc',
            'related' => 'sometimes|required|array:entity_id,label,direction', 'related.entity_id' => 'required_with:related|integer|min:1',
            'related.label' => ['sometimes', self::KEY], 'related.direction' => 'sometimes|in:incoming,outgoing',
        ]);
        $sort = $data['sort'] ?? 'id';
        $filter = $this->objectInput($request, 'properties');
        $systemSort = in_array($sort, ['id', 'name'], true);
        $query = DB::table('entities as e')->select('e.*');
        $sortField = null;
        if (isset($data['type'])) {
            $type = $data['type'];
            $this->type($type);
            $query->where('e.type', $type);
            $fields = EntityFields::definitions($type);
            $query->join(EntityStorage::table($type).' as d', 'd.entity_id', '=', 'e.id');
            foreach ($filter as $key => $value) {
                $field = $fields->get($key);
                if (!$field || $field->kind === 'relation') {
                    $query->whereRaw('(e.properties -> ?::text) = ?::jsonb', [$key, json_encode($value, JSON_THROW_ON_ERROR)]);
                } else {
                    EntityStorage::filter($query, $field, $value);
                }
            }
            $sortField = $fields->get($sort);
        } elseif ((array) $filter || !$systemSort) {
            // A field key may have different kinds, or be an extra, across types.
            $branches = null;
            $keys = [...array_keys((array) $filter), $sort];
            foreach (DB::table('entity_types')->pluck('key') as $type) {
                $rows = EntityStorage::rows($type, EntityFields::definitions($type)->only($keys));
                $branches = $branches ? $branches->unionAll($rows) : $rows;
            }
            if ($branches) {
                $query = DB::query()->fromSub($branches, 'e');
            }
            foreach ($filter as $key => $value) {
                $query->whereRaw('(e.properties -> ?::text) = ?::jsonb', [$key, json_encode($value, JSON_THROW_ON_ERROR)]);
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
            $field = isset($fields) ? $fields->get($comparison['field']) : null;
            abort_unless($field && in_array($field->kind, ['number', 'date', 'datetime'], true), 422, 'Comparisons require a model and a number, date or datetime attribute.');
            EntityFields::checkValue($field, $comparison['value']);
            $operators = ['lt' => '<', 'lte' => '<=', 'gt' => '>', 'gte' => '>='];
            $query->where('d.'.EntityStorage::column($field->key), $operators[$comparison['op']], $comparison['value']);
        }
        if (isset($data['related'])) {
            $related = $data['related'];
            $links = RelationValues::visible();
            if (isset($related['label'])) {
                $links->where('r.label', $related['label']);
            }
            $links->where(function ($pairs) use ($related) {
                foreach (['outgoing' => ['from_entity_id', 'to_entity_id'], 'incoming' => ['to_entity_id', 'from_entity_id']] as $direction => [$own, $other]) {
                    if (!isset($related['direction']) || $related['direction'] === $direction) {
                        $pairs->orWhere(fn ($pair) => $pair->whereColumn("r.$own", 'e.id')->where("r.$other", $related['entity_id']));
                    }
                }
            });
            $query->whereExists($links);
        }
        $order = $data['order'] ?? 'asc';
        if ($systemSort) {
            $query->orderBy("e.$sort", $order);
        } elseif ($sortField && $sortField->kind !== 'relation') {
            EntityStorage::sort($query, $sortField, $order);
        } else {
            $query->orderByRaw("(e.properties -> ?::text) $order NULLS LAST", [$sort]);
        }
        $page = $query->orderBy('e.id')->simplePaginate(50, page: (int) ($data['page'] ?? 1))->withQueryString();
        return [
            'data' => $this->present($page->getCollection()),
            'page' => $page->currentPage(),
            'next_page' => $page->hasMorePages() ? $page->currentPage() + 1 : null,
        ];
    }

    public function store(Request $request)
    {
        $data = $request->validate(['type' => ['required', self::KEY], 'name' => 'required|string|max:255']);
        $this->type($data['type']);
        $id = DB::table('entities')->insertGetId($data + ['properties' => '{}']);
        return response()->json($this->patch($request, $id, true), 201);
    }

    public function update(Request $request, string $entity)
    {
        $request->validate(['type' => 'missing']);
        return $this->patch($request, $entity);
    }

    private function patch(Request $request, int $id, bool $create = false)
    {
        $row = DB::table('entities')->where('id', $id)->whereNull('deleted_at')->firstOrFail();
        $data = $request->validate(['name' => 'sometimes|required|string|max:255']);
        $fields = EntityFields::definitions($row->type);
        $patch = $this->objectInput($request, 'properties');
        EntityStorage::write($row->type, $id, $fields, $patch, $create);
        foreach ($patch as $key => $value) {
            abort_if($fields->get($key)?->kind === 'relation', 422, "Set $key through related.");
        }
        if ((array) $patch) {
            DB::update('UPDATE entities SET properties = properties || ?::jsonb WHERE id = ?', [json_encode($patch, JSON_THROW_ON_ERROR), $id]);
        }
        if ($data) {
            DB::table('entities')->where('id', $id)->update($data);
        }
        $affected = [$id];
        foreach ($this->objectInput($request, 'related') as $key => $value) {
            $field = $fields->get($key);
            abort_unless($field?->kind === 'relation', 422, "Unknown relation field $key.");
            $affected = array_merge($affected, RelationValues::replace($id, $field, $value));
        }
        RelationValues::checkEntities($affected);
        return $this->show($id);
    }

    public function destroy(string $entity)
    {
        abort_unless(DB::table('entities')->where('id', $entity)->whereNull('deleted_at')->update(['deleted_at' => now()]), 404);
        return response()->noContent();
    }

    public function restore(string $entity)
    {
        abort_unless(DB::table('entities')->where('id', $entity)->update(['deleted_at' => null]), 404);
        return $this->show($entity);
    }
}
