<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('entity_fields', fn (Blueprint $table) => $table->boolean('unique')->default(false));
        Schema::create('batch_receipts', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('key', 128);
            $table->char('digest', 64);
            $table->jsonb('result');
            $table->timestampTz('expires_at')->index();
            $table->primary(['user_id', 'key']);
        });
    }
};
