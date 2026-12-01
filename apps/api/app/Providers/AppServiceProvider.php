<?php

namespace App\Providers;

use App\DataModel\SchemaReader;
use App\Models\Daemon;
use Carbon\CarbonInterval;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\View;
use Illuminate\Support\ServiceProvider;
use Laravel\Mcp\Server\Registrar;
use Laravel\Passport\Passport;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Nothing uses the device-code grant. Passport registers its /oauth/device routes when it boots, before this
        // provider does, so it is turned off here.
        Passport::$deviceCodeGrantEnabled = false;
        // The data model's overview is read once per request, and again after a structure change.
        $this->app->scoped(SchemaReader::class);
    }

    public function boot(): void
    {
        config([
            'auth.guards.api' => ['driver' => 'passport', 'provider' => 'users'],
            'mcp.custom_schemes' => ['claude', 'cursor', 'vscode'],
            'auth.guards.daemon' => ['driver' => 'vinci-daemon'],
            // A failed login takes at least this long (microseconds), longer than one bcrypt check (about 230 ms here),
            // so an unknown email answers as slowly as a wrong password and timing does not tell which accounts exist.
            'auth.timebox_duration' => 500000,
        ]);
        $this->loadMigrationsFrom(base_path('vendor/laravel/passport/database/migrations'));
        Passport::loadKeysFrom(storage_path('oauth'));
        // One scope, the data MCP server's, which /mcp requires. A client is issued only the scopes in its `scopes`
        // column, and one that asks for no scope gets this one.
        Passport::tokensCan([Registrar::OAUTH_SCOPE => 'Use the data MCP server']);
        Passport::defaultScopes(Registrar::OAUTH_SCOPE);
        // An access token lasts a day; its refresh token 90 days, and each refresh issues a new pair. The CLI's personal
        // access tokens (vinci:mcp-token) serve scripts and keep Passport's default year, which it sets apart from these.
        Passport::tokensExpireIn(CarbonInterval::day());
        Passport::refreshTokensExpireIn(CarbonInterval::days(90));
        Passport::authorizationView(fn ($parameters) => response()->view('authorize', $parameters)
            ->withHeaders(['Cache-Control' => 'no-store', 'Content-Security-Policy' => "frame-ancestors 'none'"]));
        // The daemon store: a daemon's data-server token (never its store token) names its person. The template
        // daemon has none, and a disabled daemon, or a disabled person's, is refused.
        Auth::viaRequest('vinci-daemon', fn (Request $request) => Daemon::fromMcpToken($request->bearerToken())
            ?->user()->whereNull('disabled_at')->first());
        // The OAuth consent and connected-apps pages speak the browser's language, with the apps' own messages.
        View::composer(['authorize', 'connected-apps'], function ($view) {
            // Symfony answers pt_PT; the messages folder and the lang attribute say pt-PT.
            $locale = str_replace('_', '-', request()->getPreferredLanguage(['en', 'de', 'es', 'fr', 'pt-PT']));
            $folder = is_dir(resource_path('messages')) ? resource_path('messages') : base_path('../../packages/i18n/messages');
            $view->with('locale', $locale)
                ->with('messages', json_decode(file_get_contents("$folder/$locale/connect.json"), true, flags: JSON_THROW_ON_ERROR));
        });
    }
}
