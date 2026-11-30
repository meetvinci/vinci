<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        // An admin is an account, with or without a daemon of their own.
        Schema::table('users', fn (Blueprint $table) => $table->boolean('is_admin')->default(false));

        // One row per daemon: a person's daemon, or the template daemon (no person) that holds the global
        // settings. The slug names the containers, volumes and sockets (`daemon-<slug>`), so it is never reused while
        // the row exists: a removed person's row stays, without its user, until the daemon is purged.
        Schema::create('daemons', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('slug', 63)->unique();
            $table->foreignId('user_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->string('name')->nullable();
            // Whether its daemon and sandbox run.
            $table->boolean('is_enabled')->default(true);
            // Whether the person's app also shows Models, chat settings and Sources.
            $table->boolean('is_advanced')->default(false);
            // Part of the daemon's signed token: raising it ends every token issued before.
            $table->unsignedInteger('token_version')->default(1);
            $table->timestampTz('removed_at')->nullable();
            $table->timestampsTz();
        });

        DB::table('daemons')->insert([
            'id' => (string) Str::uuid7(),
            'slug' => 'template',
            'name' => 'Template',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::drop('daemons');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('is_admin'));
    }
};
