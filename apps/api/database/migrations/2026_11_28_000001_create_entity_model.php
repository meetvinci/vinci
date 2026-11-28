<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Laravel's schema builder manages tables within a PostgreSQL namespace.
        DB::statement('CREATE SCHEMA IF NOT EXISTS entity');

        Schema::create('entity_types', function (Blueprint $table) {
            $table->string('key', 64)->primary();
            $table->text('label');
            $table->text('plural_label');
            $table->text('icon')->nullable();
        });

        Schema::create('entity_fields', function (Blueprint $table) {
            $table->string('type', 64);
            $table->string('key', 64);
            $table->string('kind', 16);
            $table->text('label');
            $table->boolean('required')->default(false);
            $table->jsonb('settings')->default('{}');
            $table->integer('position')->default(0);
            $table->primary(['type', 'key']);
            $table->foreign('type')->references('key')->on('entity_types');
        });

        Schema::create('entities', function (Blueprint $table) {
            $table->id();
            $table->string('type', 64)->index();
            $table->text('name');
            $table->jsonb('properties');
            $table->softDeletesTz();
            $table->unique(['id', 'type']);
            $table->foreign('type')->references('key')->on('entity_types');
        });

        Schema::create('relations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('from_entity_id')->constrained('entities');
            $table->string('label', 64);
            $table->foreignId('to_entity_id')->constrained('entities');
            $table->jsonb('properties')->default('{}');
            $table->unique(['from_entity_id', 'label', 'to_entity_id']);
            $table->index(['to_entity_id', 'label', 'from_entity_id'], 'relations_incoming');
        });
    }

    public function down(): void
    {
        DB::statement('DROP SCHEMA entity CASCADE');
        Schema::drop('relations');
        Schema::drop('entities');
        Schema::drop('entity_fields');
        Schema::drop('entity_types');
    }
};
