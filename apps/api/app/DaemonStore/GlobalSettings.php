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
    // The keys each section shares, by the follower's key and the template's key it reads. Tools gives the template's
    // own approval policy as the person's defaults, without its trusted servers; Secrets also shares `secrets.<name>`
    // for each of the template's secrets that has a value. Sources and the provider keys of models are still copied by
    // the hub.
    public const SECTIONS = [
        'models' => ['settings' => ['bots.defaultModel' => 'bots.defaultModel'], 'credentials' => []],
        'chat' => ['settings' => ['conversation.whenBusy' => 'conversation.whenBusy', 'conversation.hide_verbose' => 'conversation.hide_verbose', 'gifs.provider' => 'gifs.provider'], 'credentials' => []],
        'tools' => [
            'settings' => [
                'tools.approvalRules' => 'tools.approvalRules',
                'tools.approvalTimeoutMinutes' => 'tools.approvalTimeoutMinutes',
                'tools.policyDefaults' => 'tools.policy',
                'call.isAllowed' => 'call.isAllowed',
                'call.maxMinutes' => 'call.maxMinutes',
                'call.dailyMinutes' => 'call.dailyMinutes',
                'call.voice' => 'call.voice',
                'speech.voice' => 'speech.voice',
            ],
            'credentials' => ['typesafe.apiKey', 'transcription.openaiApiKey'],
        ],
        'secrets' => ['settings' => ['secrets.mode' => 'secrets.mode', 'secrets.rules' => 'secrets.rules'], 'credentials' => []],
    ];

    private const SECRET = 'secrets.';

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

        // Copies of global secrets kept from before that the template no longer has go with their values, as the
        // rules written below no longer name them.
        if ($section === 'secrets') {
            $own = json_decode(DB::table('daemon_settings')->where('daemon_id', $daemonId)->where('key', 'secrets.rules')->value('value') ?? '[]', true);
            $shared['credentials'] = [...$shared['credentials'], ...collect(is_array($own) ? $own : [])
                ->filter(fn (mixed $rule) => is_array($rule) && ($rule['isGlobal'] ?? false) === true && is_string($rule['name'] ?? null))
                ->map(fn (array $rule) => self::SECRET.$rule['name'])
                ->reject(fn (string $key) => collect($shared['credentials'])->contains('key', $key))
                ->map(fn (string $key) => ['key' => $key, 'value' => null, 'created_at' => null, 'updated_at' => null])
                ->values()->all()];
        }

        foreach ($shared['settings'] as ['key' => $key, 'value' => $value]) {
            $value = $key === 'secrets.rules' ? self::rules($daemonId, json_decode($value, true)) : $value;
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
        $settings = DB::table('daemon_settings')->where('daemon_id', $template)->whereIn('key', array_values($settingKeys))->pluck('value', 'key');
        $secrets = in_array('secrets', $sections, true) ? self::secrets($template, $settings['secrets.rules'] ?? null) : [];
        $credentialKeys = [
            ...array_merge(...array_map(fn (string $section) => self::SECTIONS[$section]['credentials'], $sections)),
            ...array_map(fn (array $rule) => self::SECRET.$rule['name'], $secrets),
        ];
        $credentials = DB::table('daemon_credentials')->where('daemon_id', $template)->whereIn('key', $credentialKeys)->get(['key', 'value', 'created_at', 'updated_at'])->keyBy('key');

        return [
            'settings' => array_map(fn (string $key, string $from) => ['key' => $key, 'value' => match ($key) {
                'tools.policyDefaults' => self::defaults($settings[$from] ?? null),
                'secrets.rules' => self::json(array_map(fn (array $rule) => [...$rule, 'isGlobal' => true], $secrets)),
                default => $settings[$from] ?? null,
            }], array_keys($settingKeys), $settingKeys),
            'credentials' => array_map(fn (string $key) => [
                'key' => $key,
                'value' => $credentials[$key]->value ?? null,
                'created_at' => $credentials[$key]->created_at ?? null,
                'updated_at' => $credentials[$key]->updated_at ?? null,
            ], $credentialKeys),
        ];
    }

    // The template's approval policy as a person's defaults: its controls, never the servers the template trusts.
    private static function defaults(?string $policy): ?string
    {
        $decoded = $policy === null ? null : json_decode($policy, true);

        return is_array($decoded) ? self::json([...$decoded, 'trusted' => []]) : null;
    }

    /**
     * The template's secrets that have a value.
     *
     * @return list<array{name: string, hosts: list<string>}>
     */
    private static function secrets(string $template, ?string $rules): array
    {
        $decoded = $rules === null ? null : json_decode($rules, true);
        $listed = collect(is_array($decoded) ? $decoded : [])->filter(fn (mixed $rule) => is_array($rule) && is_string($rule['name'] ?? null) && is_array($rule['hosts'] ?? null));
        $stored = DB::table('daemon_credentials')->where('daemon_id', $template)->whereIn('key', $listed->map(fn (array $rule) => self::SECRET.$rule['name']))->pluck('key')->flip();

        return $listed->filter(fn (array $rule) => isset($stored[self::SECRET.$rule['name']]))
            ->map(fn (array $rule) => ['name' => $rule['name'], 'hosts' => array_values($rule['hosts'])])->values()->all();
    }

    // The person's own secrets, then the global ones, which win on a name both have. Copies of global secrets the person
    // kept from before (`isGlobal`) are left out: the template's list replaces them. The daemon merges the same way when
    // it reads (secret-query.rules.ts).
    private static function rules(string $daemonId, array $global): string
    {
        $names = array_flip(array_column($global, 'name'));
        $own = json_decode(DB::table('daemon_settings')->where('daemon_id', $daemonId)->where('key', 'secrets.rules')->value('value') ?? '[]', true);
        $kept = collect(is_array($own) ? $own : [])->filter(fn (mixed $rule) => is_array($rule) && ($rule['isGlobal'] ?? false) !== true && ! isset($names[$rule['name'] ?? '']));

        return self::json([...$kept->values()->all(), ...$global]);
    }

    private static function json(array $value): string
    {
        return json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
}
