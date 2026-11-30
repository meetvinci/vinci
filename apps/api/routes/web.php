<?php

use App\Http\Controllers\InternalAdminController;
use App\Http\Controllers\InternalAuditController;
use App\Http\Controllers\InternalDaemonController;
use App\Http\Controllers\InternalHubController;
use App\Http\Controllers\LoginController;
use App\Http\Controllers\InternalSessionController;
use App\Http\Controllers\InternalUserController;
use App\Http\Middleware\InternalToken;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => 'ok');

// The login, public through the edge. Only the form needs a session, for its CSRF token.
Route::prefix('auth')->group(function () {
    Route::middleware('web')->group(function () {
        Route::get('login', [LoginController::class, 'form']);
        Route::post('login', [LoginController::class, 'login'])->middleware('throttle:30,1');
    });
    Route::get('logout', [LoginController::class, 'logout']);
    Route::any('required', [LoginController::class, 'required']);
});

// The hub only: the edge never routes /internal, and only the hub shares a network with this app besides Caddy.
// A browser's login, from the vinci_session cookie the hub passes on.
Route::prefix('internal/session')->middleware([InternalToken::class, 'auth:sanctum'])->group(function () {
    Route::get('/', [InternalSessionController::class, 'show']);
    Route::post('password', [InternalSessionController::class, 'password'])->middleware('throttle:30,1');
});

// The hub's admin panel: the people (an account with a daemon each), the admins, and password resets.
Route::middleware(InternalToken::class)->group(function () {
    Route::get('internal/daemons', [InternalDaemonController::class, 'index']);
    Route::post('internal/daemons', [InternalDaemonController::class, 'store']);
    Route::patch('internal/daemons/{slug}', [InternalDaemonController::class, 'update']);
    Route::delete('internal/daemons/{slug}', [InternalDaemonController::class, 'destroy']);
    Route::post('internal/daemons/{slug}/undo', [InternalDaemonController::class, 'undo']);
    Route::get('internal/admins', [InternalAdminController::class, 'index']);
    Route::put('internal/admins/{email}', [InternalAdminController::class, 'put']);
    Route::delete('internal/admins/{email}', [InternalAdminController::class, 'delete']);
    Route::post('internal/users/{email}/password', [InternalUserController::class, 'password']);
});

// The hub's own state: pins, global settings modes, people to adopt, the start sync and the audit trail.
Route::middleware(InternalToken::class)->group(function () {
    Route::get('internal/pins', [InternalHubController::class, 'pins']);
    Route::put('internal/pins/{slug}', [InternalHubController::class, 'pin']);
    Route::get('internal/sections', [InternalHubController::class, 'sections']);
    Route::put('internal/sections', [InternalHubController::class, 'saveSections']);
    Route::post('internal/adopted', [InternalHubController::class, 'adopted']);
    Route::get('internal/start-sync', [InternalHubController::class, 'startSync']);
    Route::put('internal/start-sync', [InternalHubController::class, 'saveStartSync']);
    Route::get('internal/audit', [InternalAuditController::class, 'index']);
    Route::post('internal/audit', [InternalAuditController::class, 'store']);
    Route::get('internal/audit/last-start', [InternalAuditController::class, 'lastStart']);
});
