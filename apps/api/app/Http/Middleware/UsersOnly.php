<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Laravel\Mcp\Enums\ErrorCode;
use Symfony\Component\HttpFoundation\Response;

// The data MCP server (/mcp) and its OAuth consent serve only a user: an account the `user` Gate passes, one with an
// active personal space. It is asked on every request, so an admin-only account, or an admin whose personal space is
// turned off, is refused with tokens that are otherwise valid, and served again once the personal space is on.
class UsersOnly
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        // A guest goes on: on /mcp the token guard before this has already refused one, and the consent page sends it
        // to the login page.
        if ($user === null || $user->can('user')) {
            return $next($request);
        }

        // The consent (shown, approved, or approved by itself for a client consented to before) issues nothing: the page
        // says why instead of asking.
        if ($request->routeIs('passport.authorizations.*')) {
            return response()->view('authorize', ['user' => $user, 'refused' => true], 403)
                ->withHeaders(['Cache-Control' => 'no-store', 'Content-Security-Policy' => "frame-ancestors 'none'"]);
        }

        // An MCP client: 403, the specification's answer to a valid token that may not do this, with a JSON-RPC error
        // as laravel/mcp's own refusals carry, which clients show. No WWW-Authenticate challenge: a 401, or a 403 with
        // `insufficient_scope`, would send the client to authorize again, which the consent refuses.
        return response()->json(['jsonrpc' => '2.0', 'error' => [
            'code' => ErrorCode::INVALID_REQUEST->value,
            'message' => 'Forbidden: this account has no active personal space, so it cannot use the data MCP server.',
        ]], 403);
    }
}
