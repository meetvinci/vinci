<?php

use App\Batches;
use App\Entries;
use App\Fields;
use App\FileLinks;
use App\Files;
use App\FileSearch;
use App\Relations;
use App\Tables;
use Illuminate\Support\Facades\Route;

// The upload ticket is its own bearer credential: no session.
Route::put('files/upload-content', [Files::class, 'receive']);

// A browser's login, from the vinci_session cookie. The download is opened as a link, often with no Referer or Origin.
Route::middleware(['web', 'auth'])->group(function () {
    Route::pattern('entry_id', '[0-9]{1,19}');
    Route::pattern('relation_id', '[0-9]{1,19}');
    Route::prefix('files')->whereUuid('file_id')->group(function () {
        Route::post('/', [Files::class, 'upload']);
        Route::get('/', [Files::class, 'index']);
        Route::delete('/', [Files::class, 'destroy']);
        Route::get('summary', [Files::class, 'summary']);
        Route::patch('bulk', [Files::class, 'bulk']);
        Route::post('trash', [Files::class, 'trash']);
        Route::post('restore', [Files::class, 'restore']);
        Route::post('reindex', [Files::class, 'retry']);
        Route::post('download', [Files::class, 'download']);
        Route::post('search', [FileSearch::class, 'search']);
        Route::get('{file_id}', [Files::class, 'show']);
        Route::patch('{file_id}', [Files::class, 'update']);
        Route::get('{file_id}/passages', [Files::class, 'passages']);
        Route::get('{file_id}/pages/{number}', [Files::class, 'page'])->where('number', '[0-9]{1,6}');
        Route::get('{file_id}/content', [Files::class, 'content']);
        Route::put('{file_id}/entries/{entry_id}', [FileLinks::class, 'link']);
        Route::delete('{file_id}/entries/{entry_id}', [FileLinks::class, 'unlink']);
    });
    Route::get('entries/{entry_id}/files', [FileLinks::class, 'index']);
    Route::put('entries/{entry_id}/sources/{field_key}', [FileLinks::class, 'setSource']);
    Route::delete('entries/{entry_id}/sources/{field_key}', [FileLinks::class, 'unsetSource']);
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
    Route::post('entries/{entry_id}/restore', [Entries::class, 'restore']);
    Route::get('entries/{entry_id}', [Entries::class, 'readEntry'])->name('entries.show');
    Route::apiResource('entries', Entries::class)->parameters(['entries' => 'entry_id'])->except('show');
    Route::apiResource('relations', Relations::class)->parameters(['relations' => 'relation_id']);
});
