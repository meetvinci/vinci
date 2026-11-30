<?php

namespace App\DaemonStore;

use App\Models\Daemon;
use App\Models\DaemonSection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

// The global settings a daemon reads in place of its own rows while one of its sections follows the template. Each
// shared key answers with the template's value, or null when the template has none, so the daemon falls back to the
// default and never to its own value. A daemon whose section is overridden gets nothing of that section, credential
// values included. Overriding a section copies these values into the daemon's own rows (override()).
class GlobalSettings extends DaemonStore
{
    // The keys each section shares. Sources and the provider keys of models are still copied by the hub.
    public const SECTIONS = [
        'chat' => ['settings' => ['conversation.whenBusy', 'conversation.hide_verbose', 'gifs.provider'], 'credentials' => []],
    ];

    public function index()
    {
        $daemon = $this->daemon();
        $sections = self::modes($daemon->id);
        $shared = self::shared($daemon->id, array_keys(array_filter($sections, fn (string $mode) => $mode === 'global')));

        return [
            'sections' => collect($sections)->map(fn (string $mode, string $section) => ['section' => $section, 'mode' => $mode])->values()->all(),
            'settings' => $shared['settings'],
            'credentials' => array_map(fn (array $row) => ['key' => $row['key'], 'created_at' => $row['created_at'], 'updated_at' => $row['updated_at']], $shared['credentials']),
        ];
    }

    // A global credential's value, only for a key of a section this daemon follows.
    public function read(Request $request)
    {
        $key = $request->validate(['key' => ['required', 'string', 'max:1024']])['key'];
        $daemon = $this->daemon();
        $followed = array_keys(array_filter(self::modes($daemon->id), fn (string $mode) => $mode === 'global'));
        $row = collect(self::shared($daemon->id, $followed)['credentials'])->firstWhere('key', $key);

        abort_if($row === null || $row['value'] === null, 404);

        return ['value' => Crypt::decryptString($row['value'])];
    }

    // Makes the shared values of a section the daemon's own, as it saw them while following: a key the template has no
    // value for is removed. Runs in the caller's transaction, under the daemon's lock.
    public static function override(string $daemonId, string $section): void
    {
        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', ['vinci:daemon:'.$daemonId]);

        $shared = self::shared($daemonId, [$section]);
        $now = (int) floor(microtime(true) * 1000);

        foreach ($shared['settings'] as ['key' => $key, 'value' => $value]) {
            $own = DB::table('daemon_settings')->where('daemon_id', $daemonId)->where('key', $key);

            if ($value === null) {
                $own->delete();
            } else {
                DB::table('daemon_settings')->upsert(
                    [['id' => (string) Str::uuid7(), 'daemon_id' => $daemonId, 'key' => $key, 'value' => $value, 'updated_at' => $now]],
                    ['daemon_id', 'key'],
                    ['value', 'updated_at'],
                );
            }
        }

        foreach ($shared['credentials'] as ['key' => $key, 'value' => $value]) {
            $own = DB::table('daemon_credentials')->where('daemon_id', $daemonId)->where('key', $key);

            if ($value === null) {
                $own->delete();
            } else {
                DB::table('daemon_credentials')->upsert(
                    [['id' => (string) Str::uuid7(), 'daemon_id' => $daemonId, 'key' => $key, 'value' => $value, 'created_at' => $now, 'updated_at' => $now]],
                    ['daemon_id', 'key'],
                    ['value', 'updated_at'],
                );
            }
        }
    }

    /** @return array<string, string> section => mode, for the sections that have a row */
    public static function modes(string $daemonId): array
    {
        return DaemonSection::query()->where('daemon_id', $daemonId)->whereIn('section', array_keys(self::SECTIONS))->pluck('mode', 'section')->all();
    }

    /**
     * The template's values of the given sections' keys for one daemon. Credential values stay encrypted.
     *
     * @param  list<string>  $sections
     * @return array{settings: list<array{key: string, value: ?string}>, credentials: list<array{key: string, value: ?string, created_at: ?int, updated_at: ?int}>}
     */
    private static function shared(string $daemonId, array $sections): array
    {
        $template = Daemon::query()->where('slug', Daemon::TEMPLATE)->value('id');
        $sections = array_values(array_intersect(array_keys(self::SECTIONS), $sections));

        if ($template === null || $template === $daemonId || $sections === []) {
            return ['settings' => [], 'credentials' => []];
        }

        $settingKeys = array_merge(...array_map(fn (string $section) => self::SECTIONS[$section]['settings'], $sections));
        $credentialKeys = array_merge(...array_map(fn (string $section) => self::SECTIONS[$section]['credentials'], $sections));
        $settings = DB::table('daemon_settings')->where('daemon_id', $template)->whereIn('key', $settingKeys)->pluck('value', 'key');
        $credentials = DB::table('daemon_credentials')->where('daemon_id', $template)->whereIn('key', $credentialKeys)->get(['key', 'value', 'created_at', 'updated_at'])->keyBy('key');

        return [
            'settings' => array_map(fn (string $key) => ['key' => $key, 'value' => $settings[$key] ?? null], $settingKeys),
            'credentials' => array_map(fn (string $key) => [
                'key' => $key,
                'value' => $credentials[$key]->value ?? null,
                'created_at' => $credentials[$key]->created_at ?? null,
                'updated_at' => $credentials[$key]->updated_at ?? null,
            ], $credentialKeys),
        ];
    }
}
