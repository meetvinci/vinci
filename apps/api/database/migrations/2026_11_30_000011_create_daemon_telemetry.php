<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Each bot's model and tool spans and its ten-second metric intervals, as the daemon's telemetry recorder settles
// them. Kept without expiry for now; a bot's rows go when the daemon clears its history or deletes it.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('daemon_telemetry_spans', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('daemon_id')->constrained()->cascadeOnDelete();
            $table->uuid('bot_id');
            // The recorder's own ids: unique per daemon, so a batch sent twice is stored once.
            $table->text('span_id');
            $table->text('trace_id');
            $table->text('parent_id')->nullable();
            $table->text('name')->nullable();
            $table->double('started_ms');
            $table->double('ended_ms');
            $table->jsonb('attributes');
            $table->jsonb('events');
            $table->jsonb('links');
            $table->jsonb('status');
            $table->unique(['daemon_id', 'span_id']);
            $table->index(['daemon_id', 'bot_id', 'trace_id', 'started_ms']);
            $table->index(['daemon_id', 'bot_id', 'started_ms']);
        });

        Schema::create('daemon_telemetry_metrics', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('daemon_id')->constrained()->cascadeOnDelete();
            $table->uuid('bot_id');
            $table->bigInteger('interval_ms');
            $table->text('series_key');
            $table->text('name');
            $table->text('kind');
            $table->text('unit')->nullable();
            $table->jsonb('attributes');
            $table->bigInteger('count');
            $table->double('sum');
            $table->double('min');
            $table->double('max');
            $table->unique(['daemon_id', 'bot_id', 'interval_ms', 'series_key']);
            $table->index(['daemon_id', 'bot_id', 'name', 'interval_ms']);
        });

        foreach (['daemon_telemetry_spans', 'daemon_telemetry_metrics'] as $table) {
            DB::statement("ALTER TABLE {$table} ADD FOREIGN KEY (daemon_id, bot_id) REFERENCES daemon_bots (daemon_id, id) ON DELETE CASCADE");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('daemon_telemetry_metrics');
        Schema::dropIfExists('daemon_telemetry_spans');
    }
};
