<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // What the hub keeps for the install. The hub is its only writer; purging a daemon deletes its pin and modes with
    // its row, and the audit trail outlives the people it names.
    public function up(): void
    {
        Schema::table('daemons', function (Blueprint $table) {
            // The daemon's server ID, pinned by the hub on first contact: a daemon that answers with another is refused.
            $table->uuid('server_id')->nullable()->unique();
            // Created by an apply with an empty volume: the hub makes it follow every global section, then clears this.
            $table->boolean('is_new')->default(false);
        });

        // Per daemon and settings section: whether it follows the template (`global`) or not, and the last copy's result.
        // A daemon without rows existed before global settings and counts as overridden on every section.
        Schema::create('daemon_sections', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('daemon_id')->constrained()->cascadeOnDelete();
            $table->string('section', 20);
            $table->string('mode', 20);
            $table->string('sync', 20);
            $table->text('error')->nullable();
            $table->timestampsTz();
            $table->unique(['daemon_id', 'section']);
        });

        // The admin audit trail, append only: who read or changed what, never content. People are named by slug, so an
        // entry stays after they are purged.
        Schema::create('audit_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->timestampTz('created_at', 6)->index();
            $table->string('admin');
            $table->string('kind', 10);
            $table->string('action');
            $table->text('detail')->nullable();
            $table->string('user_slug', 63)->nullable()->index();
            $table->string('bot_id')->nullable();
            $table->bigInteger('conversation_id')->nullable();
            $table->unsignedSmallInteger('status');
        });

        // Each global sync at a hub start that finished: the version it ran for and its audit entry. The newest counts.
        Schema::create('start_syncs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('version');
            $table->uuid('audit_entry_id')->nullable();
            $table->timestampTz('created_at', 6);
        });
    }

    public function down(): void
    {
        Schema::drop('start_syncs');
        Schema::drop('audit_entries');
        Schema::drop('daemon_sections');
        Schema::table('daemons', fn (Blueprint $table) => $table->dropColumn(['server_id', 'is_new']));
    }
};
