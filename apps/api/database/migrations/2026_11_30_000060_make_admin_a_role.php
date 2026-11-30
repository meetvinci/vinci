<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Admin becomes a role: every account with `is_admin` gets a row in Ladder's `user_role`, and the column goes. Ladder's
// own migration makes the table with no constraints; a role goes with its account, and an account holds each role once.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_role', function (Blueprint $table) {
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->unique(['user_id', 'role']);
        });
        DB::statement("insert into user_role (user_id, role, created_at, updated_at) select id, 'admin', now(), now() from users where is_admin");
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('is_admin'));
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->boolean('is_admin')->default(false));
        DB::statement("update users set is_admin = true where id in (select user_id from user_role where role = 'admin')");
        DB::table('user_role')->where('role', 'admin')->delete();
        Schema::table('user_role', function (Blueprint $table) {
            $table->dropUnique(['user_id', 'role']);
            $table->dropForeign(['user_id']);
        });
    }
};
