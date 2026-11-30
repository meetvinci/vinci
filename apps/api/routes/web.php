<?php

use App\Http\Controllers\LoginController;
use App\Http\Controllers\InternalSessionController;
use App\Http\Controllers\InternalUserController;
use App\Http\Middleware\InternalToken;
// The daemon store.
use App\DaemonStore\BotPreferences;
use App\DaemonStore\Bots;
use App\DaemonStore\Credentials;
use App\DaemonStore\Daemons;
use App\DaemonStore\Devices;
use App\DaemonStore\PairingGrants;
use App\DaemonStore\Settings;
use App\DaemonStore\SidebarSections;
use App\DaemonStore\Telemetry;
use App\Http\Middleware\DaemonToken;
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

// The hub's admin panel.
Route::prefix('internal/users/{email}')->middleware(InternalToken::class)->group(function () {
    Route::put('/', [InternalUserController::class, 'put']);
    Route::post('password', [InternalUserController::class, 'password']);
    Route::delete('/', [InternalUserController::class, 'delete']);
});

// Each daemon's own rows, reached only with that daemon's token (through the hub's internal listener in an install).
Route::prefix('internal/daemon')->middleware(DaemonToken::class)->group(function () {
    Route::get('/', [Daemons::class, 'show']);
    Route::get('settings', [Settings::class, 'index']);
    Route::put('settings', [Settings::class, 'update']);
    Route::post('settings/ensure', [Settings::class, 'ensure']);
    Route::get('credentials', [Credentials::class, 'index']);
    Route::put('credentials', [Credentials::class, 'update']);
    Route::post('credentials/read', [Credentials::class, 'read']);
    Route::get('devices', [Devices::class, 'index']);
    Route::delete('devices/{device}', [Devices::class, 'destroy'])->whereUuid('device');
    Route::put('devices/{device}/push', [Devices::class, 'push'])->whereUuid('device');
    Route::put('devices/{device}/web-push', [Devices::class, 'webPush'])->whereUuid('device');
    Route::post('pairing-grants', [PairingGrants::class, 'store']);
    Route::post('pairing-grants/redeem', [PairingGrants::class, 'redeem']);
    Route::get('bots', [Bots::class, 'index']);
    Route::post('bots', [Bots::class, 'store']);
    Route::patch('bots', [Bots::class, 'update']);
    Route::delete('bots/{bot}', [Bots::class, 'destroy'])->whereUuid('bot');
    Route::get('bot-starts', [Bots::class, 'starts']);
    Route::delete('bot-starts/{bot}', [Bots::class, 'started'])->whereUuid('bot');
    Route::get('bot-preferences', [BotPreferences::class, 'index']);
    Route::put('bot-preferences/{bot}', [BotPreferences::class, 'update'])->whereUuid('bot');
    Route::post('bot-preferences/arrange', [BotPreferences::class, 'arrange']);
    Route::get('sidebar-sections', [SidebarSections::class, 'index']);
    Route::post('sidebar-sections', [SidebarSections::class, 'store']);
    Route::patch('sidebar-sections/{section}', [SidebarSections::class, 'update'])->whereUuid('section');
    Route::delete('sidebar-sections/{section}', [SidebarSections::class, 'destroy'])->whereUuid('section');
    Route::post('sidebar-sections/arrange', [SidebarSections::class, 'arrange']);
    Route::post('bots/{bot}/telemetry', [Telemetry::class, 'store'])->whereUuid('bot');
    Route::post('bots/{bot}/telemetry/trace', [Telemetry::class, 'trace'])->whereUuid('bot');
    Route::post('bots/{bot}/telemetry/traces', [Telemetry::class, 'traces'])->whereUuid('bot');
    Route::post('bots/{bot}/telemetry/metrics', [Telemetry::class, 'metrics'])->whereUuid('bot');
    Route::delete('bots/{bot}/telemetry', [Telemetry::class, 'destroy'])->whereUuid('bot');
});
