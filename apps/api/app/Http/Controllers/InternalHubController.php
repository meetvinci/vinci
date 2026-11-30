<?php

namespace App\Http\Controllers;

use App\DaemonStore\GlobalSettings;
use App\Models\Daemon;
use App\Models\DaemonSection;
use App\Models\StartSync;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// The hub's own state, which it alone writes: each daemon's pinned server ID, the global settings modes, the people an
// apply made who should follow global settings, and the last start sync.
class InternalHubController
{
    private const SECTIONS = ['models', 'chat', 'tools', 'secrets', 'sources'];

    public function pins(): JsonResponse
    {
        return response()->json(['pins' => (object) Daemon::query()->whereNotNull('server_id')->pluck('server_id', 'slug')->all()]);
    }

    // A pin is set once: a daemon pinned to another server ID, or a server ID pinned to another daemon, is a conflict.
    public function pin(Request $request, string $slug): JsonResponse
    {
        $serverId = $request->validate(['server_id' => ['required', 'uuid']])['server_id'];
        $daemon = Daemon::query()->where('slug', $slug)->first();

        if ($daemon === null) {
            return response()->json(['error' => 'not_found'], 404);
        }

        if ($daemon->server_id !== null && $daemon->server_id !== $serverId) {
            return response()->json(['error' => 'pinned_elsewhere'], 409);
        }

        try {
            $daemon->update(['server_id' => $serverId]);
        } catch (UniqueConstraintViolationException) {
            return response()->json(['error' => 'server_id_taken'], 409);
        }

        return response()->json(['pinned' => true]);
    }

    public function sections(): JsonResponse
    {
        $users = [];

        foreach (DaemonSection::query()->join('daemons', 'daemons.id', '=', 'daemon_sections.daemon_id')->get(['daemons.slug', 'section', 'mode', 'sync', 'error']) as $row) {
            $users[$row->slug][$row->section] = ['mode' => $row->mode, 'sync' => $row->sync, ...($row->error === null ? [] : ['error' => $row->error])];
        }

        return response()->json(['users' => (object) array_map(fn (array $sections) => (object) $sections, $users)]);
    }

    // The whole state at once, as the hub keeps it: rows of daemons it does not name go, slugs without a daemon are
    // skipped. A section that read the template's rows and is now overridden gets those values as its own, in the same
    // transaction, so the person starts from what they saw.
    public function saveSections(Request $request): JsonResponse
    {
        $input = $request->validate([
            'users' => ['present', 'array'],
            'users.*' => ['array'],
            'users.*.*.mode' => ['required', 'in:global,overridden'],
            'users.*.*.sync' => ['required', 'in:pending,in-sync,failed'],
            'users.*.*.error' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        DB::transaction(function () use ($input) {
            $daemons = Daemon::query()->whereIn('slug', array_keys($input['users']))->pluck('id', 'slug');
            $followed = DaemonSection::query()->where('mode', 'global')->get(['daemon_id', 'section'])->map(fn (DaemonSection $row) => "{$row->daemon_id}/{$row->section}")->flip();
            $overridden = [];
            DaemonSection::query()->delete();

            foreach ($input['users'] as $slug => $sections) {
                foreach (array_intersect_key($sections, array_flip(self::SECTIONS)) as $section => $state) {
                    if (isset($daemons[$slug])) {
                        DaemonSection::query()->create(['daemon_id' => $daemons[$slug], 'section' => $section, 'mode' => $state['mode'], 'sync' => $state['sync'], 'error' => $state['error'] ?? null]);

                        if ($state['mode'] === 'overridden' && isset($followed["{$daemons[$slug]}/{$section}"])) {
                            $overridden[] = [$daemons[$slug], $section];
                        }
                    }
                }
            }

            // In one order, so two saves never wait on each other's daemon locks.
            foreach (collect($overridden)->sortBy(fn (array $pair) => implode('/', $pair))->values() as [$daemon, $section]) {
                GlobalSettings::override($daemon, $section);
            }
        });

        return response()->json(['saved' => true]);
    }

    // `bun deploy.ts apply` marks people whose volume it created; the hub makes them follow global settings and clears it.
    public function adopted(Request $request): JsonResponse
    {
        $slugs = $request->validate(['slugs' => ['present', 'array'], 'slugs.*' => ['string']])['slugs'];
        Daemon::query()->whereIn('slug', $slugs)->update(['is_new' => false]);

        return response()->json(['adopted' => true]);
    }

    public function startSync(): JsonResponse
    {
        $last = StartSync::query()->latest()->first();

        return response()->json(['record' => $last === null ? null : ['version' => $last->version, 'row' => $last->audit_entry_id]]);
    }

    public function saveStartSync(Request $request): JsonResponse
    {
        $input = $request->validate(['version' => ['required', 'string', 'max:100'], 'row' => ['present', 'nullable', 'uuid']]);
        StartSync::query()->create(['version' => $input['version'], 'audit_entry_id' => $input['row']]);

        return response()->json(['saved' => true]);
    }
}
