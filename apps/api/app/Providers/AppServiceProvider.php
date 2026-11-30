<?php

namespace App\Providers;

use Illuminate\Http\Request;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\View;
use Illuminate\Support\Facades\Auth;
use Laravel\Passport\Passport;
use App\Models\OAuthUser;
// The daemon store.
use App\Models\Daemon;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        config([
            'auth.providers.oauth' => ['driver' => 'eloquent', 'model' => OAuthUser::class],
            'auth.guards.api' => ['driver' => 'passport', 'provider' => 'oauth'],
            'mcp.custom_schemes' => ['claude', 'cursor', 'vscode'],
            'auth.guards.daemon' => ['driver' => 'vinci-daemon'],
            // A failed login takes at least this long (microseconds), longer than one bcrypt check (about 230 ms here),
            // so an unknown email answers as slowly as a wrong password and timing does not tell which accounts exist.
            'auth.timebox_duration' => 500000,
        ]);
        $this->loadMigrationsFrom(base_path('vendor/laravel/passport/database/migrations'));
        Passport::loadKeysFrom(storage_path('oauth'));
        Passport::authorizationView(fn ($parameters) => response()->view('authorize', $parameters)
            ->withHeaders(['Cache-Control' => 'no-store', 'Content-Security-Policy' => "frame-ancestors 'none'"]));
        // The daemon store: a daemon's data-server token (never its store token) names its person. The template
        // daemon has none, and a disabled daemon, or a disabled person's, is refused.
        Auth::viaRequest('vinci-daemon', fn (Request $request) => Daemon::fromMcpToken($request->bearerToken())
            ?->user()->whereNull('disabled_at')->first());
        // The OAuth consent and connected-apps pages speak the browser's language, with the apps' own messages.
        View::composer(['authorize', 'connected-apps'], function ($view) {
            $locale = request()->getPreferredLanguage(['en', 'de', 'es', 'fr', 'pt-PT']);
            $folder = is_dir(resource_path('messages')) ? resource_path('messages') : base_path('../../packages/i18n/messages');
            $view->with('locale', $locale)
                ->with('messages', json_decode(file_get_contents("$folder/$locale/connect.json"), true, flags: JSON_THROW_ON_ERROR));
        });
    }
}
