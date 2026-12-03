<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// The first data model, its file links and value sources go; the next one starts empty and keeps none of their rows.
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP SCHEMA IF EXISTS data CASCADE');
        foreach (['value_sources', 'file_entries', 'relations', 'entries', 'fields', 'tables', 'batch_receipts'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
