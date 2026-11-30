<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Scopes are enforced: /mcp requires `mcp:use`, and a client is issued only the scopes in its `scopes` column. A new
// client starts with none, and the MCP package adds `mcp:use` to each one it registers; every client made before this
// (the registered MCP clients and the CLI's) gets `mcp:use`.
// Tokens without the scope would now be refused with a 403, which MCP clients do not answer by signing in again, and
// their refresh tokens would only issue more of them. They are revoked, with their refresh tokens and unused codes, so
// the client gets a 401 and signs in again once, under the client it already registered. The CLI's tokens carry the
// scope and keep working.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('oauth_clients', fn (Blueprint $table) => $table->text('scopes')->default('[]'));
        DB::table('oauth_clients')->update(['scopes' => json_encode(['mcp:use'])]);

        $unscoped = fn ($query) => $query->where('revoked', false)
            ->where(fn ($query) => $query->whereNull('scopes')->orWhere('scopes', 'not like', '%"mcp:use"%'));
        DB::table('oauth_auth_codes')->where($unscoped)->update(['revoked' => true]);
        $tokens = DB::table('oauth_access_tokens')->where($unscoped);
        DB::table('oauth_refresh_tokens')->whereIn('access_token_id', (clone $tokens)->select('id'))->update(['revoked' => true]);
        $tokens->update(['revoked' => true]);
    }
};
