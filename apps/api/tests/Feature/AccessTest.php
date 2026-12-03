<?php

use App\Models\User;
use Laravel\Passport\Client;
use Laravel\Passport\Passport;

// Each kind of account, and what the two Gates answer for it: `admin` (may it administer: the admin role) and `user`
// (does it belong to the team: a personal space, its daemon enabled and not removed).
dataset('accounts', [
    'a user' => [fn () => User::factory()->withSpace()->create(), false, true],
    'an admin who is also a user' => [fn () => User::factory()->admin()->withSpace()->create(), true, true],
    'an admin-only account' => [fn () => User::factory()->admin()->create(), true, false],
    'an admin whose personal space is off' => [fn () => User::factory()->admin()->withSpace(['is_enabled' => false])->create(), true, false],
    'a user whose personal space is off' => [fn () => User::factory()->withSpace(['is_enabled' => false])->create(), false, false],
    'a user whose daemon is marked removed' => [fn () => User::factory()->withSpace(['removed_at' => now()])->create(), false, false],
    'an account without a daemon' => [fn () => User::factory()->create(), false, false],
]);

it('tells the hub whether an account may administer, and lists it among the admins', function (User $account, bool $admin) {
    $this->actingAs($account)->withHeaders(hub())->getJson('/internal/session')->assertOk()->assertJsonPath('admin', $admin);

    expect(nextRequest()->withHeaders(hub())->getJson('/internal/admins')->assertOk()->json('admins'))->{$admin ? 'toContain' : 'not'}->toContain($account->email);
})->with('accounts');

it('opens the Files library only to a user', function (User $account, bool $admin, bool $user) {
    $this->actingAs($account)->getJson('/api/files')->assertStatus($user ? 200 : 403);
})->with('accounts');

it('serves the data MCP server only to a user, with a token that holds the mcp:use scope', function (User $account, bool $admin, bool $user) {
    Passport::actingAs($account, ['mcp:use']);
    $this->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'ping'])->assertStatus($user ? 200 : 403);
})->with('accounts');

it('refuses a token without the mcp:use scope, even a user\'s', function () {
    Passport::actingAs(User::factory()->withSpace()->create(), []);

    $this->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'ping'])->assertForbidden();
});

it('asks for consent to the data MCP server only for a user, and explains the refusal to anyone else', function (User $account, bool $admin, bool $user) {
    $client = Client::factory()->create(['redirect_uris' => ['https://client.example/callback'], 'scopes' => ['mcp:use']]);
    $query = http_build_query(['client_id' => $client->id, 'redirect_uri' => 'https://client.example/callback', 'response_type' => 'code', 'scope' => 'mcp:use', 'state' => 'state']);

    $consent = $this->actingAs($account)->get('/oauth/authorize?'.$query);
    $approval = nextRequest()->actingAs($account)->post('/oauth/authorize', ['state' => 'state', 'client_id' => $client->id, 'auth_token' => 'token']);

    if ($user) {
        $consent->assertOk()->assertSee($client->name);
    } else {
        $consent->assertForbidden();
        $approval->assertForbidden();
    }
})->with('accounts');

it('tells the user on the consent page what an approved app can do, the Files library only when Files is set up', function (?string $secret, bool $files) {
    config(['files.disk.secret' => $secret]);
    $client = Client::factory()->create(['redirect_uris' => ['https://client.example/callback'], 'scopes' => ['mcp:use']]);
    $query = http_build_query(['client_id' => $client->id, 'redirect_uri' => 'https://client.example/callback', 'response_type' => 'code', 'scope' => 'mcp:use', 'state' => 'state']);

    $this->actingAs(User::factory()->withSpace()->create())->withHeaders(['Accept-Language' => 'en'])->get('/oauth/authorize?'.$query)->assertOk()
        ->assertSee('This app can read, create, change and delete tables, fields, links and entries in the data model, which every user of this app instance shares.')
        ->{$files ? 'assertSee' : 'assertDontSee'}('It can also find, read, save, rename, tag and move to the trash the files in your own Files library.');
})->with([
    'without Files' => [null, false],
    'with Files' => ['secret', true],
]);
