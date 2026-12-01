<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class Tables extends DataController
{
    public function index()
    {
        return DB::table('tables')->orderBy('table_key')->get();
    }

    public function show(string $tableKey)
    {
        $row = $this->table($tableKey);
        $row->fields = Fields::definitions($tableKey)->values();

        return $row;
    }

    private function metadata(Request $request): array
    {
        return $request->validate([
            'label' => 'sometimes|required|string|max:255', 'plural_label' => 'sometimes|required|string|max:255',
            'icon' => 'nullable|string|max:128',
        ]);
    }

    public function store(Request $request)
    {
        $key = $request->validate(['table_key' => ['required', 'string', self::KEY]])['table_key'];
        $values = $this->metadata($request) + ['table_key' => $key, 'label' => $key, 'plural_label' => $key];
        abort_unless(DB::table('tables')->insertOrIgnore($values), 409, 'Table already exists.');
        EntryStorage::create($key);

        return response()->json($this->show($key), 201);
    }

    public function update(Request $request, string $tableKey)
    {
        $request->validate(['table_key' => 'missing']);
        $values = $this->metadata($request);
        if ($values) {
            DB::table('tables')->where('table_key', $tableKey)->update($values);
        }

        return $this->show($tableKey);
    }

    public function destroy(string $tableKey)
    {
        $this->table($tableKey);
        abort_if(DB::table('entries')->where('table_key', $tableKey)->exists(), 409, 'Table still has entries.');
        abort_if(DB::table('fields')->where('table_key', '!=', $tableKey)->where('settings->target_table_key', $tableKey)->exists(),
            409, 'Another table still targets this table.');
        DB::statement('DROP TABLE '.EntryStorage::sqlTable($tableKey));
        DB::table('fields')->where('table_key', $tableKey)->delete();
        DB::table('tables')->where('table_key', $tableKey)->delete();

        return response()->noContent();
    }
}
