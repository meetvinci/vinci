<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// What each daemon stores for itself: its bots, their preferences and start flags, sidebar sections, settings,
// paired devices, pairing grants and credentials. Only the daemon writes its rows, through /internal/daemon; the
// product rules stay in the daemon. Times are the daemon's epoch milliseconds, as it reads them back. Every row
// names its daemon, and a row that points at another (a preference at its bot, a grant at the device that issued
// it) points through (daemon_id, id), so it can never point into another daemon's rows.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('daemon_settings', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $this->daemon($table);
            $table->text('key');
            $table->text('value');
            $table->bigInteger('updated_at');
            $table->unique(['daemon_id', 'key']);
        });

        // Values are encrypted with the API's own key and leave only through the daemon's own routes.
        Schema::create('daemon_credentials', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $this->daemon($table);
            $table->text('key');
            $table->text('value');
            $table->bigInteger('created_at');
            $table->bigInteger('updated_at');
            $table->unique(['daemon_id', 'key']);
        });

        Schema::create('daemon_devices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $this->daemon($table);
            $table->text('name');
            $table->text('token_hash')->unique();
            $table->bigInteger('created_at');
            $table->text('push_token')->nullable();
            $table->text('push_url')->nullable();
            // A browser's Web Push subscription: endpoint, keys and the device's platform.
            $table->jsonb('web_push')->nullable();
            $table->unique(['daemon_id', 'id']);
        });

        Schema::create('daemon_pairing_grants', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $this->daemon($table);
            $table->text('pin_hash');
            $table->uuid('issued_by')->nullable();
            $table->bigInteger('expires_at');
            $table->integer('failed_attempts')->default(0);
            $table->unique(['daemon_id', 'pin_hash']);
            $table->index(['daemon_id', 'issued_by']);
        });

        Schema::create('daemon_bots', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $this->daemon($table);
            $table->text('name');
            $table->text('handle');
            $table->text('instructions');
            $table->text('model_provider');
            $table->text('model_id');
            $table->text('thinking_level');
            // The daemon's JSON values, kept as it wrote them.
            $table->text('avatar')->nullable();
            $table->text('permission');
            $table->text('inherit');
            $table->text('fallback_model')->nullable();
            $table->text('shared_skills')->nullable();
            $table->text('shared_mcp')->nullable();
            $table->text('disabled_skills')->nullable();
            $table->bigInteger('created_at');
            $table->bigInteger('updated_at');
            $table->unique(['daemon_id', 'handle']);
            $table->unique(['daemon_id', 'id']);
        });

        // A bot made over the owner socket starts when its owner first opens its chat.
        Schema::create('daemon_bot_starts', function (Blueprint $table) {
            $table->uuid('bot_id')->primary();
            $this->daemon($table);
        });

        Schema::create('daemon_sidebar_sections', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $this->daemon($table);
            $table->text('name');
            $table->integer('rank');
            $table->boolean('is_collapsed')->default(false);
            $table->bigInteger('updated_at');
            $table->unique(['daemon_id', 'id']);
        });

        Schema::create('daemon_bot_preferences', function (Blueprint $table) {
            $table->uuid('bot_id')->primary();
            $this->daemon($table);
            $table->boolean('is_pinned')->default(false);
            $table->boolean('is_hidden')->default(false);
            $table->integer('rank')->nullable();
            $table->uuid('section_id')->nullable();
            $table->boolean('is_muted')->default(false);
            $table->bigInteger('muted_until')->nullable();
            $table->bigInteger('read_through_entry_id')->default(0);
            $table->text('when_busy')->nullable();
            $table->bigInteger('updated_at');
        });

        DB::statement('ALTER TABLE daemon_pairing_grants ADD FOREIGN KEY (daemon_id, issued_by) REFERENCES daemon_devices (daemon_id, id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE daemon_bot_starts ADD FOREIGN KEY (daemon_id, bot_id) REFERENCES daemon_bots (daemon_id, id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE daemon_bot_preferences ADD FOREIGN KEY (daemon_id, bot_id) REFERENCES daemon_bots (daemon_id, id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE daemon_bot_preferences ADD FOREIGN KEY (daemon_id, section_id) REFERENCES daemon_sidebar_sections (daemon_id, id) ON DELETE SET NULL (section_id)');
    }

    public function down(): void
    {
        foreach (['daemon_bot_preferences', 'daemon_sidebar_sections', 'daemon_bot_starts', 'daemon_bots', 'daemon_pairing_grants', 'daemon_devices', 'daemon_credentials', 'daemon_settings'] as $table) {
            Schema::dropIfExists($table);
        }
    }

    private function daemon(Blueprint $table): void
    {
        $table->foreignUuid('daemon_id')->constrained()->cascadeOnDelete();
    }
};
