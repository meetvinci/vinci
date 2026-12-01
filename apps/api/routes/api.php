<?php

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
