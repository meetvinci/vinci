<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    // Include per-table entry storage when Laravel enumerates tables for schema maintenance.
    ->registered(fn () => config([
        'database.connections.pgsql.search_path' => 'public,data',
        'database.connections.pgsql.dont_drop' => ['public.spatial_ref_sys'],
    ]))
    ->withRouting(using: function () {
        require __DIR__.'/../routes/web.php';
        Route::prefix('api')->group(__DIR__.'/../routes/api.php');
    })
    ->withCommands()
    ->withMiddleware(function (Middleware $middleware) {
        $dataApi = fn (Request $request) => $request->is('api/*', 'mcp', 'internal/mcp', 'internal/daemon', 'internal/daemon/*');
        $middleware->trimStrings(except: [$dataApi]);
        $middleware->convertEmptyStringsToNull(except: [$dataApi]);
        // A page that needs a login (the OAuth consent, connected apps) sends a guest to the login page and back. Everything
        // else gets a 401 instead (see the exception rendering below).
        $middleware->redirectGuestsTo(fn (Request $request) => '/auth/login?redirect_url='.rawurlencode($request->getRequestUri()));
        // The hub's server-to-server calls: Caddy never routes /internal, and InternalToken guards it.
        $middleware->preventRequestForgery(except: ['internal/*']);
        // Reached only through the edge (Caddy), which sets X-Forwarded-For, and from the hub: the login rate limit
        // counts the visitor's address, not Caddy's.
        $middleware->trustProxies(at: '*');
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => $request->is('api/*'));
        // An expired login form (Laravel turns the CSRF mismatch into a 419): show a fresh one rather than an error.
        // Every other error is its status alone, with an HTTP error's own headers (Allow, Retry-After): no message,
        // stack or wording that names the framework.
        $exceptions->render(fn (Throwable $error, Request $request) => match (true) {
            $request->is('api/*') => null,
            $error instanceof HttpResponseException => null,
            $error->getPrevious() instanceof TokenMismatchException => response('', 302, ['Location' => '/auth/login?redirect_url='.rawurlencode((string) $request->input('redirect_url', '/'))]),
            $error instanceof HttpExceptionInterface => response('', $error->getStatusCode(), $error->getHeaders()),
            // No login, or an ended one: only a page of the web guard goes to the login page. The hub's calls under
            // /internal, MCP clients (/mcp and /internal/mcp, whose 401 carries WWW-Authenticate) and JSON get a 401.
            $error instanceof AuthenticationException => $request->expectsJson() || $request->is('internal/*') || array_diff($error->guards(), [null, 'web']) !== []
                ? response('', 401)
                : response('', 302, ['Location' => $error->redirectTo($request)]),
            $error instanceof ValidationException => response('', $error->status),
            default => response('', 500),
        });
    })
    ->create();
