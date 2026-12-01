<?php

use App\Models\Daemon;
use App\Models\User;
use Tests\TestCase;

// What a daemon sends to its own store, as the daemon does: camelCase keys, its own signed token.
function asDaemon(Daemon $daemon): TestCase
{
    return nextRequest()->withToken($daemon->daemonToken());
}

function followModels(Daemon $daemon, string $mode): void
{
    nextRequest()->withHeaders(hub())->putJson('/internal/sections', ['users' => [$daemon->slug => ['models' => ['mode' => $mode, 'sync' => 'in-sync']]]])
        ->assertOk();
}

beforeEach(function () {
    $this->template = Daemon::query()->where('slug', Daemon::TEMPLATE)->firstOrFail();
    $this->daemon = User::factory()->withSpace()->create()->daemon;

    // The admin sets the default model in global settings: the template daemon's own row.
    asDaemon($this->template)->putJson('/internal/daemon/settings', ['records' => [['key' => 'bots.defaultModel', 'value' => '"global-model"']], 'updatedAt' => 1])
        ->assertNoContent();
    asDaemon($this->daemon)->putJson('/internal/daemon/settings', ['records' => [['key' => 'bots.defaultModel', 'value' => '"own-model"']], 'updatedAt' => 1])
        ->assertNoContent();
});

it('gives a daemon that follows global settings the template\'s values, and one that overrides them nothing', function () {
    followModels($this->daemon, 'global');

    asDaemon($this->daemon)->getJson('/internal/daemon/global')->assertOk()
        ->assertJsonPath('sections', [['section' => 'models', 'mode' => 'global']])
        ->assertJsonPath('settings', [['key' => 'bots.defaultModel', 'value' => '"global-model"']]);

    // Overriding makes what the daemon saw its own.
    followModels($this->daemon, 'overridden');

    asDaemon($this->daemon)->getJson('/internal/daemon/global')->assertOk()->assertJsonPath('settings', []);
    asDaemon($this->daemon)->getJson('/internal/daemon/settings')->assertOk()->assertJson([['key' => 'bots.defaultModel', 'value' => '"global-model"']]);
});

it('refuses a daemon\'s settings write made with stale section modes, and changes nothing', function () {
    followModels($this->daemon, 'global');
    $write = ['records' => [['key' => 'bots.defaultModel', 'value' => '"newer-model"']], 'updatedAt' => 2];

    asDaemon($this->daemon)->putJson('/internal/daemon/settings', [...$write, 'modes' => ['models:overridden']])->assertStatus(412);
    asDaemon($this->daemon)->getJson('/internal/daemon/settings')->assertOk()->assertJson([['key' => 'bots.defaultModel', 'value' => '"own-model"']]);

    asDaemon($this->daemon)->putJson('/internal/daemon/settings', [...$write, 'modes' => ['models:global']])->assertNoContent();
    asDaemon($this->daemon)->getJson('/internal/daemon/settings')->assertOk()->assertJson([['key' => 'bots.defaultModel', 'value' => '"newer-model"']]);
});
