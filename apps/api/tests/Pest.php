<?php

use App\Models\User;
use Database\Factories\UserFactory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| Every feature test runs on a fresh vinci_test database, each inside a transaction that is rolled back.
|
*/

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

// The folders Laravel writes in, which git leaves out: its bootstrap caches, compiled views and the Passport keys.
foreach (['bootstrap/cache', 'storage/framework/views', 'storage/framework/cache', 'storage/oauth', 'storage/logs'] as $folder) {
    if (! is_dir(__DIR__.'/../'.$folder)) {
        mkdir(__DIR__.'/../'.$folder, 0700, true);
    }
}

// Laravel reads a .env file at every boot, and Pest's printer reports its absence as a warning in every test. The API
// takes its settings from the environment and phpunit.xml, so an empty one (git leaves it out) stands in.
if (! file_exists(__DIR__.'/../.env')) {
    touch(__DIR__.'/../.env');
}

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
*/

// The hub's bearer header for /internal.
function hub(): array
{
    return ['Authorization' => 'Bearer '.config('vinci.internal_token')];
}

// See TestCase::nextRequest().
function nextRequest(): TestCase
{
    return test()->nextRequest();
}

// Logs in through the login form, as a browser does, and returns the vinci_session cookie's session ID.
function logIn(User $user, string $password = UserFactory::PASSWORD): string
{
    $response = nextRequest()->post('/auth/login', ['email' => $user->email, 'password' => $password]);
    $response->assertRedirect('/');

    return $response->getCookie('vinci_session')->getValue();
}

// The hub's login check with a browser's vinci_session cookie.
function checkSession(?string $session): TestResponse
{
    // A JSON request carries cookies only with credentials.
    $request = nextRequest()->withHeaders(hub())->withCredentials();

    return ($session === null ? $request : $request->withCookie('vinci_session', $session))->getJson('/internal/session');
}
