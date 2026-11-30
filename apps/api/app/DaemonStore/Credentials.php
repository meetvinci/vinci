<?php

namespace App\DaemonStore;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

// The daemon's secrets and tokens (secrets.<name>, MCP logins, API keys). Values are encrypted with the API's key at
// rest. read() is the only route anywhere that returns a value, and only to the daemon that saved it; the list holds
// keys and times alone, and nothing logs a value.
class Credentials extends DaemonStore
{
    private const TABLE = 'daemon_credentials';

    private const KEY = ['required', 'string', 'max:1024'];

    public function index()
    {
        return $this->rows(self::TABLE)->orderBy('key')->get(['key', 'created_at', 'updated_at']);
    }

    public function read(Request $request)
    {
        $key = $request->validate(['key' => self::KEY])['key'];
        $stored = $this->rows(self::TABLE)->where('key', $key)->value('value');

        abort_if($stored === null, 404);

        return ['value' => Crypt::decryptString($stored)];
    }

    // A null value removes the credential.
    public function update(Request $request)
    {
        $this->requireSameModes($request);

        $input = $request->validate(['key' => self::KEY, 'value' => ['present', 'nullable', 'string'], 'updated_at' => DaemonStore::MS]);

        if ($input['value'] === null) {
            $this->rows(self::TABLE)->where('key', $input['key'])->delete();

            return response()->noContent();
        }

        DB::table(self::TABLE)->upsert(
            [$this->owned([
                'id' => (string) Str::uuid7(),
                'key' => $input['key'],
                'value' => Crypt::encryptString($input['value']),
                'created_at' => $input['updated_at'],
                'updated_at' => $input['updated_at'],
            ])],
            ['daemon_id', 'key'],
            ['value', 'updated_at'],
        );

        return response()->noContent();
    }
}
