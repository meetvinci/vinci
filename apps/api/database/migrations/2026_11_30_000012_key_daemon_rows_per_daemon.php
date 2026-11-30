<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Rows the daemon names by its own ids are keyed by (daemon_id, id), so a daemon cannot learn whether an id exists in
// another daemon (a create answers the same either way). Metric intervals are kept per recorder (scope), so a batch
// sent again after a lost answer is stored once; reads add the recorders' intervals up.
return new class extends Migration
{
    private const KEYS = [
        'daemon_bots' => 'id',
        'daemon_devices' => 'id',
        'daemon_sidebar_sections' => 'id',
        'daemon_bot_starts' => 'bot_id',
        'daemon_bot_preferences' => 'bot_id',
    ];

    public function up(): void
    {
        foreach (self::KEYS as $table => $column) {
            DB::statement("ALTER TABLE {$table} DROP CONSTRAINT {$table}_pkey, ADD PRIMARY KEY (daemon_id, {$column})");
        }

        DB::statement("ALTER TABLE daemon_telemetry_metrics ADD COLUMN scope text NOT NULL DEFAULT ''");
        DB::statement('ALTER TABLE daemon_telemetry_metrics DROP CONSTRAINT daemon_telemetry_metrics_daemon_id_bot_id_interval_ms_series_key_unique');
        DB::statement('ALTER TABLE daemon_telemetry_metrics ADD CONSTRAINT daemon_telemetry_metrics_scope_unique UNIQUE (daemon_id, bot_id, scope, interval_ms, series_key)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE daemon_telemetry_metrics DROP CONSTRAINT daemon_telemetry_metrics_scope_unique');
        DB::statement('ALTER TABLE daemon_telemetry_metrics ADD CONSTRAINT daemon_telemetry_metrics_daemon_id_bot_id_interval_ms_series_key_unique UNIQUE (daemon_id, bot_id, interval_ms, series_key)');
        DB::statement('ALTER TABLE daemon_telemetry_metrics DROP COLUMN scope');

        foreach (self::KEYS as $table => $column) {
            DB::statement("ALTER TABLE {$table} DROP CONSTRAINT {$table}_pkey, ADD PRIMARY KEY ({$column})");
        }
    }
};
