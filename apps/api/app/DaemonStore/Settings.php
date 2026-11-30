<?php

namespace App\DaemonStore;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

// The daemon's key/value settings (server.id, limits, tools.policy, ...): values are the daemon's own JSON text.
class Settings extends DaemonStore
{
    private const TABLE = 'daemon_settings';

    public function index()
    {
        return $this->rows(self::TABLE)->orderBy('key')->get(['key', 'value']);
    }

    // Saves every record, replacing a stored value.
    public function update(Request $request)
    {
        $this->requireSameModes($request);

        $input = $request->validate([
            'records' => ['present', 'array', 'max:500'],
            'records.*.key' => ['required', 'string', 'max:255'],
            'records.*.value' => ['present', 'string'],
            'updated_at' => DaemonStore::MS,
        ]);

        DB::table(self::TABLE)->upsert(
            // The last value of a key sent twice wins, as when the daemon saved them one after the other.
            collect($input['records'])->keyBy('key')->values()
                ->map(fn (array $record) => $this->owned(['id' => (string) Str::uuid7(), 'key' => $record['key'], 'value' => $record['value'], 'updated_at' => $input['updated_at']]))
                ->all(),
            ['daemon_id', 'key'],
            ['value', 'updated_at'],
        );

        return response()->noContent();
    }

    // Saves the record only when the key has no value yet, and answers with the stored one.
    public function ensure(Request $request)
    {
        $this->requireSameModes($request);

        $input = $request->validate(['key' => ['required', 'string', 'max:255'], 'value' => ['present', 'string'], 'updated_at' => DaemonStore::MS]);

        DB::table(self::TABLE)->insertOrIgnore([$this->owned(['id' => (string) Str::uuid7(), ...$input])]);

        return $this->rows(self::TABLE)->where('key', $input['key'])->first(['key', 'value']);
    }
}
