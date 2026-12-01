<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;

it('logs a person in with their email and password and sends them on to a path of this site', function () {
    $user = User::factory()->create(['email' => 'ada@example.com']);

    $this->post('/auth/login', ['email' => ' Ada@Example.com ', 'password' => 'password-for-tests', 'redirect_url' => '/chats/1?tab=files'])
        ->assertRedirect('/chats/1?tab=files')
        ->assertCookie('vinci_session');
    expect(DB::table('sessions')->where('user_id', $user->id)->count())->toBe(1);

    // Never to another site, and never back to the login pages.
    foreach (['//evil.example', '/\\evil.example', 'https://evil.example/', '/auth/logout'] as $target) {
        nextRequest()->post('/auth/login', ['email' => $user->email, 'password' => 'password-for-tests', 'redirect_url' => $target])
            ->assertRedirect('/');
    }
});

it('refuses a wrong password and a disabled person with the same answer, and logs neither in', function () {
    $user = User::factory()->create();
    $disabled = User::factory()->disabled()->create();

    $wrong = $this->post('/auth/login', ['email' => $user->email, 'password' => 'not-the-password']);
    $refused = nextRequest()->post('/auth/login', ['email' => $disabled->email, 'password' => 'password-for-tests']);

    $wrong->assertStatus(401)->assertSee('Wrong email or password.');
    $refused->assertStatus(401)->assertSee('Wrong email or password.');
    expect(DB::table('sessions')->whereNotNull('user_id')->count())->toBe(0);
});

it('ends the login on the server at logout, so a copy of the cookie stops working too', function () {
    $user = User::factory()->withSpace()->create();
    $session = logIn($user);
    checkSession($session)->assertOk();

    nextRequest()->withCookie('vinci_session', $session)->post('/auth/logout')->assertRedirect('/auth/login');

    checkSession($session)->assertUnauthorized();
    expect(DB::table('sessions')->where('user_id', $user->id)->count())->toBe(0);
});

it('tells the hub who a login belongs to, without writing a session row', function () {
    $user = User::factory()->withSpace(['slug' => 'ada', 'name' => 'Ada'])->create(['email' => 'ada@example.com']);
    $session = logIn($user);
    $before = DB::table('sessions')->orderBy('id')->get()->toArray();

    checkSession($session)->assertOk()->assertExactJson([
        'email' => 'ada@example.com',
        'admin' => false,
        'daemon' => ['slug' => 'ada', 'name' => 'Ada', 'enabled' => true, 'advanced' => false],
    ]);
    // A guest and a made-up cookie are no login, and leave no guest row behind.
    checkSession(null)->assertUnauthorized();
    checkSession('made-up-session-id')->assertUnauthorized();
    checkSession(str_repeat('a', 40))->assertUnauthorized();

    expect(DB::table('sessions')->orderBy('id')->get()->toArray())->toEqual($before);
});

it('answers the login check only to the hub', function () {
    $session = logIn(User::factory()->withSpace()->create());

    nextRequest()->withCredentials()->withCookie('vinci_session', $session)->getJson('/internal/session')->assertUnauthorized();
    nextRequest()->withCredentials()->withHeaders(['Authorization' => 'Bearer not-the-token'])->withCookie('vinci_session', $session)->getJson('/internal/session')
        ->assertUnauthorized();
});
