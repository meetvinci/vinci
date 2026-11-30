<?php

use App\Batches;
use App\Entries;
use App\Fields;
use App\Files;
use App\Tables;
use App\Relations;
use Illuminate\Support\Facades\Route;

// The upload ticket is its own bearer credential: no session.
Route::put('files/upload-content', [Files::class, 'receive']);

// A browser's login, from the vinci_session cookie. The download is opened as a link, often with no Referer or Origin.
Route::middleware(['web', 'auth'])->group(function () {
    Route::post('files', [Files::class, 'upload']);
    Route::get('files', [Files::class, 'index']);
    Route::patch('files/tags', [Files::class, 'tag']);
    Route::post('files/search', [Files::class, 'search']);
    Route::post('files/reindex', [Files::class, 'retry']);
    Route::get('files/{id}/content', [Files::class, 'content'])->whereUuid('id');
    Route::apiResource('tables', Tables::class)->parameters(['tables' => 'table_key']);
    Route::prefix('tables/{table_key}/fields')->controller(Fields::class)->group(function () {
        Route::post('/', 'store');
        Route::put('order', 'reorder');
        Route::patch('{field_key}', 'update');
        Route::delete('{field_key}', 'destroy');
    });
    Route::post('batch/read', [Batches::class, 'read']);
    Route::post('batch/write', [Batches::class, 'write']);
    Route::post('entries/upsert', [Entries::class, 'upsert']);
    Route::post('entries/query', [Entries::class, 'query']);
    Route::pattern('entry_id', '[0-9]{1,19}');
    Route::pattern('relation_id', '[0-9]{1,19}');
    Route::post('entries/{entry_id}/restore', [Entries::class, 'restore']);
    Route::get('entries/{entry_id}', [Entries::class, 'readEntry'])->name('entries.show');
    Route::apiResource('entries', Entries::class)->parameters(['entries' => 'entry_id'])->except('show');
    Route::apiResource('relations', Relations::class)->parameters(['relations' => 'relation_id']);
});
