<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Two levels of mute: a muted bot still notifies its questions and approvals unless it is fully muted. A bot muted
// before stays at the first level.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('daemon_bot_preferences', function (Blueprint $table) {
            $table->boolean('is_fully_muted')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('daemon_bot_preferences', function (Blueprint $table) {
            $table->dropColumn('is_fully_muted');
        });
    }
};
