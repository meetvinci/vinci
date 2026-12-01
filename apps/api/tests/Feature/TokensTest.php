<?php

use App\Models\User;
use Illuminate\Testing\TestResponse;

function mcpPing(string $token): TestResponse
{
    return nextRequest()->withToken($token)->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'ping']);
}

it('ends a user\'s MCP tokens and other logins when they change their password, and keeps the login they changed it from', function () {
    $user = User::factory()->withSpace()->create();
    $other = User::factory()->withSpace()->create();
    $token = $user->createToken('cli', ['mcp:use'])->accessToken;
    $othersToken = $other->createToken('cli', ['mcp:use'])->accessToken;
    $laptop = logIn($user);
    $phone = logIn($user);
    mcpPing($token)->assertOk();

    nextRequest()->withHeaders(hub())->withCredentials()->withCookie('vinci_session', $laptop)
        ->postJson('/internal/session/password', ['current' => 'password-for-tests', 'password' => 'a-new-password-1234'])
        ->assertOk();

    mcpPing($token)->assertUnauthorized();
    checkSession($phone)->assertUnauthorized();
    checkSession($laptop)->assertOk();
    mcpPing($othersToken)->assertOk();
});

it('ends a user\'s MCP tokens and logins when an admin resets their password', function () {
    $user = User::factory()->withSpace()->create();
    $token = $user->createToken('cli', ['mcp:use'])->accessToken;
    $session = logIn($user);

    $password = nextRequest()->withHeaders(hub())->postJson("/internal/users/{$user->email}/password")->assertOk()->json('password');

    mcpPing($token)->assertUnauthorized();
    checkSession($session)->assertUnauthorized();
    logIn($user, $password);
});

it('ends a person\'s MCP tokens and logins when they are removed', function () {
    $user = User::factory()->withSpace()->create();
    $token = $user->createToken('cli', ['mcp:use'])->accessToken;
    $session = logIn($user);

    nextRequest()->withHeaders(hub())->deleteJson("/internal/daemons/{$user->daemon->slug}")->assertOk();

    mcpPing($token)->assertUnauthorized();
    checkSession($session)->assertUnauthorized();
});
