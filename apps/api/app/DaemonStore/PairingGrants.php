<?php

namespace App\DaemonStore;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

// One-time PINs (stored as hashes) that let a new device pair. The daemon picks the PIN, its lifetime and how many
// wrong PINs end the grants; this keeps redeeming atomic.
class PairingGrants extends DaemonStore
{
    private const TABLE = 'daemon_pairing_grants';

    private const HASH = ['required', 'string', 'size:64'];

    // Drops expired grants and saves a new one; 409 when a live grant has the same PIN, so the daemon picks another.
    public function store(Request $request)
    {
        $input = $request->validate([
            'pin_hash' => self::HASH,
            'issued_by' => ['present', 'nullable', DaemonStore::UUID],
            'expires_at' => DaemonStore::MS,
            'now' => DaemonStore::MS,
        ]);

        $this->rows(self::TABLE)->where('expires_at', '<=', $input['now'])->delete();
        abort_if($input['issued_by'] !== null && ! $this->rows(Devices::TABLE)->where('id', $input['issued_by'])->exists(), 404);

        $saved = DB::table(self::TABLE)->insertOrIgnore([$this->owned([
            'id' => (string) Str::uuid7(),
            'pin_hash' => $input['pin_hash'],
            'issued_by' => $input['issued_by'],
            'expires_at' => $input['expires_at'],
        ])]);

        abort_if($saved === 0, 409);

        return response()->noContent(201);
    }

    // A live grant with this PIN is consumed and the device created in the same transaction. The first device also
    // ends the grants the owner socket issued before it. A wrong PIN counts against every live grant, and a grant
    // with max_failed_attempts misses is gone: 404.
    public function redeem(Request $request)
    {
        $input = $request->validate([
            'pin_hash' => self::HASH,
            'now' => DaemonStore::MS,
            'max_failed_attempts' => ['required', 'integer', 'min:1', 'max:100'],
            'device' => ['required', 'array:id,name,token_hash,created_at'],
            'device.id' => ['required', DaemonStore::UUID],
            'device.name' => ['required', 'string', 'max:255'],
            'device.token_hash' => self::HASH,
            'device.created_at' => DaemonStore::MS,
        ]);

        $isFirst = ! $this->rows(Devices::TABLE)->exists();
        $consumed = $this->rows(self::TABLE)->where('pin_hash', $input['pin_hash'])->where('expires_at', '>', $input['now'])->delete();

        if ($consumed === 0) {
            $this->rows(self::TABLE)->where('expires_at', '>', $input['now'])->increment('failed_attempts');
            $this->rows(self::TABLE)->where('failed_attempts', '>=', $input['max_failed_attempts'])->delete();

            // The counting must commit, so this is an answer, not an exception that rolls the transaction back.
            return response('', 404);
        }

        DB::table(Devices::TABLE)->insert($this->owned($input['device']));

        if ($isFirst) {
            $this->rows(self::TABLE)->whereNull('issued_by')->delete();
        }

        return $this->rows(Devices::TABLE)->where('id', $input['device']['id'])->first(Devices::COLUMNS);
    }
}
