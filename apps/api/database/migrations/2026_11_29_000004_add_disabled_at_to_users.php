<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // When the admin turned this person's login off; null while they may log in. `bun deploy.ts apply` sets it from
        // users.yaml, and a disabled person has no login tokens.
        Schema::table('users', fn (Blueprint $table) => $table->timestampTz('disabled_at')->nullable());
    }
};
