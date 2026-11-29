<?php

namespace App\Providers;

use App\Accounts\Sessions;
use Illuminate\Http\Request;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;
use Illuminate\Support\Facades\Auth;
use Laravel\Passport\Passport;
use App\Models\OAuthUser;
use App\Models\User;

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
        Auth::viaRequest('vinci-daemon', function (Request $request) {
            $token = $request->bearerToken() ?? '';
            if (!str_starts_with($token, 'daemon.')) {
                return null;
            }
            [, $encoded, $signature] = array_pad(explode('.', $token, 3), 3, '');
            $secret = config('vinci.internal_token');
            if (!$secret || !hash_equals(hash_hmac('sha256', "mcp:$encoded", $secret), $signature)) {
                return null;
            }
            // The token is signed, not stored, so nothing deletes it: a disabled person's is refused here.
            return User::where('email', base64_decode($encoded, true))->whereNull('disabled_at')->first();
        });
        // The login token comes in its cookie, never in Authorization: that header carries the hub's internal token.
        Sanctum::getAccessTokenFromRequestUsing(fn (Request $request) => $request->cookie(Sessions::COOKIE));
    }
}
