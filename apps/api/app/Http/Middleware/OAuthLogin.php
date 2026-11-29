<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class OAuthLogin
{
    public function handle(Request $request, Closure $next)
    {
        if (!$request->is('oauth/authorize', 'oauth/apps', 'oauth/apps/*')) {
            return $next($request);
        }
        $locale = $request->getPreferredLanguage(['en', 'de', 'es', 'fr', 'pt-PT']);
        $folder = is_dir(resource_path('messages')) ? resource_path('messages') : base_path('../../packages/i18n/messages');
        view()->share('locale', $locale);
        view()->share('messages', json_decode(file_get_contents("$folder/$locale/connect.json"), true, flags: JSON_THROW_ON_ERROR));
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return redirect('/auth/login?redirect_url='.rawurlencode($request->getRequestUri()));
        }
        if ($request->isMethod('GET')) {
            if ($request->session()->get('consenting_user') !== $user->getKey()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
                $request->session()->put('consenting_user', $user->getKey());
            }
        } else {
            abort_unless($request->session()->get('consenting_user') === $user->getKey(), 403);
        }
        Auth::guard('web')->setUser($user);
        return $next($request);
    }
}
