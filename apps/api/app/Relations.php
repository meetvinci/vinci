<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class Relations extends DataController
{
    private function present(object $relation): object
    {
        $relation->values = json_decode($relation->values);

        return $relation;
    }

    public function index(Request $request)
    {
        $data = $request->validate(['entity_id' => 'missing', 'entry_id' => 'required_with:direction|integer|min:1',
            'direction' => 'sometimes|in:incoming,outgoing', 'label' => ['sometimes', self::KEY], 'page' => 'sometimes|integer|min:1']);
        $links = RelationValues::visible();
        if (isset($data['entry_id'])) {
            RelationValues::touching($links, $data['entry_id'], $data['direction'] ?? null);
        }
        if (isset($data['label'])) {
            $links->where('r.label', $data['label']);
        }
        $page = $links->orderBy('r.id')->simplePaginate(50, page: (int) ($data['page'] ?? 1))->through($this->present(...));

        return $this->page($page);
    }

    public function show(string $relation)
    {
        return $this->present(RelationValues::visible()->where('r.id', $relation)->firstOrFail());
    }

    public function store(Request $request)
    {
        $data = $request->validate(['from_entry_id' => 'required|integer|min:1', 'label' => ['required', self::KEY],
            'to_entry_id' => 'required|integer|min:1']);
        $ends = array_unique([$data['from_entry_id'], $data['to_entry_id']]);
        abort_unless(DB::table('entries')->whereNull('deleted_at')->whereIntegerInRaw('id', $ends)->count() === count($ends),
            422, 'Both endpoints must be active entries.');
        $existing = DB::table('relations')->where($data)->first();
        $id = $existing->id ?? DB::table('relations')->insertGetId($data);
        $this->patchValues($request, $id);
        RelationValues::checkEntries($ends);

        return response()->json($this->show($id), $existing ? 200 : 201);
    }

    private function patchValues(Request $request, int $id): void
    {
        $request->validate(['properties' => 'missing']);
        $patch = $this->objectInput($request, 'values');
        if (! (array) $patch) {
            return;
        }
        DB::update('UPDATE relations SET values = values || ?::jsonb WHERE id = ?', [json_encode($patch, JSON_THROW_ON_ERROR), $id]);
    }

    public function update(Request $request, string $relation)
    {
        $request->validate(['from_entry_id' => 'missing', 'to_entry_id' => 'missing', 'label' => 'missing']);
        $this->show($relation);
        $this->patchValues($request, $relation);

        return $this->show($relation);
    }

    public function destroy(string $relation)
    {
        $row = $this->show($relation);
        DB::table('relations')->where('id', $relation)->delete();
        RelationValues::checkEntries([$row->from_entry_id, $row->to_entry_id]);

        return response()->noContent();
    }
}
