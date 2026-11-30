<?php

namespace App\Providers;

use App\Accounts\Sessions;
use Illuminate\Http\Request;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;
use Illuminate\Support\Facades\Auth;
use Laravel\Passport\Passport;
use App\Models\OAuthUser;
// The daemon store.
use App\Models\Daemon;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        if ($this->app->bound('request') && request()->is('oauth/*')) {
            config([
                'session.driver' => 'file',
                'session.files' => sys_get_temp_dir().'/vinci-oauth-sessions',
                'session.cookie' => 'vinci_consent',
                'session.path' => '/oauth',
            ]);
        }
        config([
            'auth.providers.oauth' => ['driver' => 'eloquent', 'model' => OAuthUser::class],
            'auth.guards.api' => ['driver' => 'passport', 'provider' => 'oauth'],
            'mcp.custom_schemes' => ['claude', 'cursor', 'vscode'],
            'auth.guards.daemon' => ['driver' => 'vinci-daemon'],
        ]);
        $this->loadMigrationsFrom(base_path('vendor/laravel/passport/database/migrations'));
        Passport::loadKeysFrom(storage_path('oauth'));
        Passport::authorizationView(fn ($parameters) => response()->view('authorize', $parameters)
            ->withHeaders(['Cache-Control' => 'no-store', 'Content-Security-Policy' => "frame-ancestors 'none'"]));
        // The daemon store: a daemon's data-server token (never its store token) names its person. The template
        // daemon has none, and a disabled daemon, or a disabled person's, is refused.
        Auth::viaRequest('vinci-daemon', fn (Request $request) => Daemon::fromMcpToken($request->bearerToken())
            ?->user()->whereNull('disabled_at')->first());
        // The login token comes in its cookie, never in Authorization: that header carries the hub's internal token.
        Sanctum::getAccessTokenFromRequestUsing(fn (Request $request) => $request->cookie(Sessions::COOKIE));
    }
}
