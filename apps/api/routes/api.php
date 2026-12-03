<?php

use App\DataModel\EntriesController;
use App\DataModel\FieldsController;
use App\DataModel\RelationsController;
use App\DataModel\SchemaController;
use App\DataModel\TablesController;
use App\Files;
use App\FileSearch;
use Illuminate\Support\Facades\Route;

// The upload ticket is its own bearer credential: no session.
Route::put('files/upload-content', [Files::class, 'receive']);

// A browser's login, from the vinci_session cookie. The download is opened as a link, often with no Referer or Origin.
Route::middleware(['web', 'auth'])->group(function () {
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
    });
});

// The data model is the app instance's, for every user: an account the `user` Gate passes, as for Files.
Route::middleware(['web', 'auth', 'can:user'])->where(['table' => '[a-z][a-z0-9_]{0,61}', 'field' => '[a-z][a-z0-9_]{0,62}'])->group(function () {
    Route::get('schema', [SchemaController::class, 'show']);
    Route::prefix('tables')->group(function () {
        Route::get('/', [TablesController::class, 'index']);
        Route::post('/', [TablesController::class, 'store']);
        Route::patch('/', [TablesController::class, 'reorder']);
        Route::get('{table}', [TablesController::class, 'show']);
        Route::patch('{table}', [TablesController::class, 'update']);
        Route::delete('{table}', [TablesController::class, 'destroy']);
    });
    Route::prefix('fields/{table}')->group(function () {
        Route::post('/', [FieldsController::class, 'store']);
        Route::patch('/', [FieldsController::class, 'reorder']);
        Route::patch('{field}', [FieldsController::class, 'update']);
        Route::delete('{field}', [FieldsController::class, 'destroy']);
    });
    Route::prefix('relations')->group(function () {
        Route::get('/', [RelationsController::class, 'index']);
        Route::post('/', [RelationsController::class, 'store']);
        Route::get('{table}', [RelationsController::class, 'ofTable']);
        Route::get('{table}/{field}', [RelationsController::class, 'show']);
        Route::patch('{table}/{field}', [RelationsController::class, 'update']);
    });
    // `{id}` is any primary key value: the controller reads it as the table's key type, and binds it.
    Route::prefix('entries/{table}')->group(function () {
        Route::get('/', [EntriesController::class, 'index']);
        Route::post('/', [EntriesController::class, 'store']);
        Route::patch('/', [EntriesController::class, 'updateMany']);
        Route::delete('/', [EntriesController::class, 'destroyMany']);
        Route::get('{id}', [EntriesController::class, 'show']);
        Route::patch('{id}', [EntriesController::class, 'update']);
        Route::delete('{id}', [EntriesController::class, 'destroy']);
    });
});
