<?php

namespace App\DaemonStore;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// The daemon's bots, with the flag that gives a bot its start turn on first open. A handle is unique per daemon:
// 409. The daemon validates what a bot may be; this keeps the rows.
class Bots extends DaemonStore
{
    public const TABLE = 'daemon_bots';

    private const STARTS = 'daemon_bot_starts';

    private const COLUMNS = [
        'id', 'name', 'handle', 'instructions', 'model_provider', 'model_id', 'thinking_level', 'avatar', 'permission',
        'inherit', 'fallback_model', 'shared_skills', 'shared_mcp', 'disabled_skills', 'created_at', 'updated_at',
    ];

    public function index()
    {
        return $this->rows(self::TABLE)->orderBy('created_at')->orderBy('id')->get(self::COLUMNS);
    }

    public function starts()
    {
        return $this->rows(self::STARTS)->pluck('bot_id');
    }

    // Creates the bot and, in the same transaction, its start flag.
    public function store(Request $request)
    {
        $input = $request->validate([
            'id' => ['required', DaemonStore::UUID],
            ...$this->fields('required'),
            'created_at' => DaemonStore::MS,
        ]);

        DB::table(self::TABLE)->insert($this->owned($input));
        DB::table(self::STARTS)->insert($this->owned(['bot_id' => $input['id']]));

        return response()->json($this->rows(self::TABLE)->where('id', $input['id'])->first(self::COLUMNS), 201);
    }

    // Changes several bots in one transaction (a model swap): 404 when any of them is not this daemon's.
    public function update(Request $request)
    {
        $input = $request->validate([
            'bots' => ['required', 'array', 'min:1', 'max:1000'],
            'bots.*.id' => ['required', DaemonStore::UUID, 'distinct'],
            ...collect($this->fields('sometimes'))->mapWithKeys(fn ($rule, $field) => ["bots.*.{$field}" => $rule])->all(),
        ]);

        foreach ($input['bots'] as $bot) {
            $changes = collect($bot)->only(array_diff(self::COLUMNS, ['id', 'created_at']))->all();
            abort_if($this->rows(self::TABLE)->where('id', $bot['id'])->update($changes) === 0, 404);
        }

        return $this->rows(self::TABLE)->whereIn('id', array_column($input['bots'], 'id'))->get(self::COLUMNS);
    }

    // Its preferences and start flag go with it.
    public function destroy(string $bot)
    {
        $this->rows(self::TABLE)->where('id', $bot)->delete();

        return response()->noContent();
    }

    public function started(string $bot)
    {
        $this->rows(self::STARTS)->where('bot_id', $bot)->delete();

        return response()->noContent();
    }

    // Every field for a new bot ($presence 'required'), or any of them for a change ('sometimes').
    private function fields(string $presence): array
    {
        $text = [$presence, 'string', 'max:255'];
        $json = [$presence === 'required' ? 'present' : 'sometimes', 'nullable', 'string', 'json', 'max:65536'];

        return [
            'name' => $text,
            'handle' => $text,
            'instructions' => [$presence === 'required' ? 'present' : 'sometimes', 'string', 'max:1048576'],
            'model_provider' => $text,
            'model_id' => $text,
            'thinking_level' => $text,
            'permission' => $text,
            'inherit' => [$presence, 'string', 'json', 'max:65536'],
            'avatar' => $json,
            'fallback_model' => $json,
            'shared_skills' => $json,
            'shared_mcp' => $json,
            'disabled_skills' => $json,
            'updated_at' => [$presence, ...DaemonStore::MS],
        ];
    }
}
