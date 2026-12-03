<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The data model's metadata: presentation and behaviour only. The tables, columns, keys and foreign keys themselves are
// real ones in `public` (`_<table key>`), read from PostgreSQL's catalog. A row here never stands in for one of those.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('data_tables', function (Blueprint $table) {
            $table->string('table_key', 62)->primary();
            $table->string('icon', 64)->nullable();
            $table->string('color', 32)->nullable();
            $table->text('note')->nullable();
            $table->jsonb('translations')->nullable();
            $table->string('display_template', 255)->nullable();
            $table->boolean('hidden')->default(false);
            $table->string('sort_field', 63)->nullable();
            $table->string('archive_field', 63)->nullable();
            $table->string('archive_value', 255)->nullable();
            $table->string('unarchive_value', 255)->nullable();
            $table->integer('sort')->nullable();
        });

        Schema::create('data_fields', function (Blueprint $table) {
            $table->id();
            $table->string('table_key', 62);
            $table->string('field_key', 63);
            $table->jsonb('special')->nullable();
            $table->string('interface', 64)->nullable();
            $table->jsonb('options')->nullable();
            $table->string('display', 64)->nullable();
            $table->jsonb('display_options')->nullable();
            $table->boolean('readonly')->default(false);
            $table->boolean('hidden')->default(false);
            $table->integer('sort')->nullable();
            $table->string('width', 16)->default('full');
            $table->text('note')->nullable();
            $table->jsonb('translations')->nullable();
            $table->unique(['table_key', 'field_key']);
        });

        Schema::create('data_relations', function (Blueprint $table) {
            $table->id();
            $table->string('many_table', 62);
            $table->string('many_field', 63);
            $table->string('one_table', 62)->nullable();
            $table->string('one_field', 63)->nullable();
            $table->string('junction_field', 63)->nullable();
            $table->string('sort_field', 63)->nullable();
            $table->string('one_deselect_action', 16)->default('nullify');
            $table->unique(['many_table', 'many_field']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('data_relations');
        Schema::dropIfExists('data_fields');
        Schema::dropIfExists('data_tables');
    }
};
