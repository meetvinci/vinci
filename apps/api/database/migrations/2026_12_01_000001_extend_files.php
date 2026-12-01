<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('files', function (Blueprint $table) {
            $table->string('kind')->default('other');
            $table->integer('page_count')->nullable();
            $table->integer('width')->nullable();
            $table->integer('height')->nullable();
            $table->bigInteger('duration_ms')->nullable();
            $table->jsonb('notes')->default('[]');
            $table->jsonb('source')->nullable();
            $table->timestampTz('trashed_at')->nullable();
        });
        Schema::table('file_chunks', function (Blueprint $table) {
            $table->text('heading')->nullable();
            $table->jsonb('location')->default('{}');
            $table->jsonb('boxes')->default('[]');
        });
        Schema::create('file_pages', function (Blueprint $table) {
            $table->foreignUuid('file_id')->constrained()->cascadeOnDelete();
            $table->integer('number');
            $table->integer('width');
            $table->integer('height');
            $table->bigInteger('time_ms')->nullable();
            $table->primary(['file_id', 'number']);
        });
        Schema::create('file_entries', function (Blueprint $table) {
            $table->foreignUuid('file_id')->constrained()->cascadeOnDelete();
            $table->foreignId('entry_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('created_at')->useCurrent();
            $table->primary(['file_id', 'entry_id']);
            $table->index('entry_id');
        });
        // Entries are the app instance's, files one user's: each user keeps their own source beside a shared value.
        Schema::create('value_sources', function (Blueprint $table) {
            $table->id();
            $table->foreignId('entry_id')->constrained()->cascadeOnDelete();
            $table->string('field_key', 64);
            $table->string('owner');
            $table->foreignUuid('file_id')->index()->constrained()->cascadeOnDelete();
            $table->foreignId('chunk_id')->nullable()->index()->constrained('file_chunks')->nullOnDelete();
            $table->integer('page')->nullable();
            $table->text('quote');
            $table->jsonb('value');
            $table->string('bot_name')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->unique(['entry_id', 'field_key', 'owner']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('value_sources');
        Schema::dropIfExists('file_entries');
        Schema::dropIfExists('file_pages');
        Schema::table('file_chunks', fn (Blueprint $table) => $table->dropColumn(['heading', 'location', 'boxes']));
        Schema::table('files', fn (Blueprint $table) => $table->dropColumn(
            ['kind', 'page_count', 'width', 'height', 'duration_ms', 'notes', 'source', 'trashed_at']));
    }
};
