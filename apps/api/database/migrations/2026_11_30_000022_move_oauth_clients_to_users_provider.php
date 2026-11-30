<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Passport's tokens moved from a second model on the users table (provider oauth) to User (provider users). The guard
// refuses a token whose client names another provider, and vinci:mcp-token finds its client by provider name: the CLI
// client moves with them, so the tokens it issued keep working.
return new class extends Migration
{
    public function up(): void
    {
        DB::table('oauth_clients')->where('provider', 'oauth')->update(['provider' => 'users']);
    }
};
