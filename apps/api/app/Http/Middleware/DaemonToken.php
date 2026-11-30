<?php

namespace App\Http\Middleware;

use App\Models\Daemon;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

// The /internal/daemon routes: only a daemon's own signed token, and every route then works on that daemon's rows
// alone. A disabled or removed daemon, or one whose token_version was raised, is refused. The daemon speaks
// camelCase keys and the tables snake_case ones: keys are renamed both ways here, values never.
class DaemonToken
{
    public const ATTRIBUTE = 'daemon';

    public function handle(Request $request, Closure $next): Response
    {
        $daemon = Daemon::fromDaemonToken($request->bearerToken());

        if ($daemon === null) {
            return response('', 401);
        }

        $request->attributes->set(self::ATTRIBUTE, $daemon);
        $request->replace(self::keys($request->all(), Str::snake(...)));

        $response = $next($request);
        $response->headers->set('Cache-Control', 'no-store');

        if ($response instanceof JsonResponse) {
            $response->setData(self::keys($response->getData(true), Str::camel(...)));
        }

        return $response;
    }

    private static function keys(mixed $value, callable $rename): mixed
    {
        if (! is_array($value)) {
            return $value;
        }

        $renamed = [];

        foreach ($value as $key => $item) {
            $renamed[is_string($key) ? $rename($key) : $key] = self::keys($item, $rename);
        }

        return $renamed;
    }
}
