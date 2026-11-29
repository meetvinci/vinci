<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('files', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('owner');
            $table->string('name');
            $table->string('mime_type');
            $table->unsignedInteger('size');
            $table->jsonb('tags')->default('[]');
            $table->string('status')->default('pending');
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['owner', 'created_at']);
        });
        Schema::create('file_chunks', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('file_id')->constrained()->cascadeOnDelete();
            $table->integer('ordinal');
            $table->text('text');
            $table->integer('page')->nullable();
            $table->unique(['file_id', 'ordinal']);
        });
        Schema::create('jobs', function (Blueprint $table) {
            $table->id();
            $table->string('queue')->index();
            $table->longText('payload');
            $table->unsignedTinyInteger('attempts');
            $table->unsignedInteger('reserved_at')->nullable();
            $table->unsignedInteger('available_at');
            $table->unsignedInteger('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('jobs');
        Schema::dropIfExists('file_chunks');
        Schema::dropIfExists('files');
    }
};
