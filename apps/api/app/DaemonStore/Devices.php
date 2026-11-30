<?php

namespace App\DaemonStore;

use Illuminate\Http\Request;

// The devices paired with the daemon: a token hash each, and where to push.
class Devices extends DaemonStore
{
    public const TABLE = 'daemon_devices';

    public const COLUMNS = ['id', 'name', 'token_hash', 'created_at', 'push_token', 'push_url', 'web_push'];

    public function index()
    {
        return $this->rows(self::TABLE)->orderBy('created_at')->orderBy('id')->get(self::COLUMNS);
    }

    public function destroy(string $device)
    {
        $this->rows(self::TABLE)->where('id', $device)->delete();

        return response()->noContent();
    }

    // An app's push token belongs to one device: it leaves any other device of this daemon that had it.
    public function push(Request $request, string $device)
    {
        $input = $request->validate(['push_token' => ['present', 'nullable', 'string', 'max:4096'], 'push_url' => ['present', 'nullable', 'string', 'max:4096']]);
        $this->found($device);

        if ($input['push_token'] !== null) {
            $this->rows(self::TABLE)->where('push_token', $input['push_token'])->update(['push_token' => null, 'push_url' => null]);
        }

        $this->rows(self::TABLE)->where('id', $device)->update($input);

        return response()->noContent();
    }

    // A browser's Web Push subscription belongs to one device: its endpoint leaves any other device of this daemon.
    // With if_endpoint, the subscription is cleared only while it still is that one (an expired subscription).
    public function webPush(Request $request, string $device)
    {
        $input = $request->validate([
            'web_push' => ['present', 'nullable', 'json', 'max:16384'],
            'if_endpoint' => ['sometimes', 'string', 'max:4096'],
        ]);
        $this->found($device);

        $endpoint = $input['web_push'] === null ? null : (json_decode($input['web_push'], true)['subscription']['endpoint'] ?? null);

        if ($endpoint !== null) {
            $this->rows(self::TABLE)->whereRaw("web_push->'subscription'->>'endpoint' = ?", [$endpoint])->update(['web_push' => null]);
        }

        $this->rows(self::TABLE)->where('id', $device)
            ->when(isset($input['if_endpoint']), fn ($query) => $query->whereRaw("web_push->'subscription'->>'endpoint' = ?", [$input['if_endpoint']]))
            ->update(['web_push' => $input['web_push']]);

        return response()->noContent();
    }

    private function found(string $device): void
    {
        abort_unless($this->rows(self::TABLE)->where('id', $device)->exists(), 404);
    }
}
