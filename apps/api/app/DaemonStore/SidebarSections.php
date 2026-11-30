<?php

namespace App\DaemonStore;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// The owner's sidebar sections. Removing one leaves its bots in no section.
class SidebarSections extends DaemonStore
{
    public const TABLE = 'daemon_sidebar_sections';

    private const COLUMNS = ['id', 'name', 'rank', 'is_collapsed', 'updated_at'];

    private const NAME = ['string', 'max:255'];

    public function index()
    {
        return $this->rows(self::TABLE)->orderBy('rank')->orderBy('id')->get(self::COLUMNS);
    }

    public function store(Request $request)
    {
        $input = $request->validate([
            'id' => ['required', DaemonStore::UUID],
            'name' => ['required', ...self::NAME],
            'rank' => ['required', 'integer'],
            'updated_at' => DaemonStore::MS,
        ]);

        DB::table(self::TABLE)->insert($this->owned($input));

        return response()->json($this->rows(self::TABLE)->where('id', $input['id'])->first(self::COLUMNS), 201);
    }

    public function update(Request $request, string $section)
    {
        $values = $request->validate([
            'name' => ['sometimes', 'required', ...self::NAME],
            'is_collapsed' => ['sometimes', 'boolean'],
            'updated_at' => DaemonStore::MS,
        ]);

        abort_if($this->rows(self::TABLE)->where('id', $section)->update($values) === 0, 404);

        return $this->rows(self::TABLE)->where('id', $section)->first(self::COLUMNS);
    }

    public function destroy(string $section)
    {
        abort_if($this->rows(self::TABLE)->where('id', $section)->delete() === 0, 404);

        return response()->noContent();
    }

    // Ranks the sections in this order, in one transaction: 404 when any of them is not this daemon's.
    public function arrange(Request $request)
    {
        $input = $request->validate([
            'section_ids' => ['present', 'array', 'max:1000'],
            'section_ids.*' => ['required', DaemonStore::UUID, 'distinct'],
            'updated_at' => DaemonStore::MS,
        ]);

        abort_unless($this->rows(self::TABLE)->whereIn('id', $input['section_ids'])->count() === count($input['section_ids']), 404);

        foreach ($input['section_ids'] as $rank => $section) {
            $this->rows(self::TABLE)->where('id', $section)->update(['rank' => $rank, 'updated_at' => $input['updated_at']]);
        }

        return response()->noContent();
    }
}
