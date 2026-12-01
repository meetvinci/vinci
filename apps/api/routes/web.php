<?php

use App\DaemonStore\BotPreferences;
use App\DaemonStore\Bots;
use App\DaemonStore\Credentials;
use App\DaemonStore\Daemons;
use App\DaemonStore\Devices;
use App\DaemonStore\GlobalSettings;
use App\DaemonStore\PairingGrants;
use App\DaemonStore\Settings;
use App\DaemonStore\SidebarSections;
// The daemon store.
use App\DaemonStore\Telemetry;
use App\Http\Controllers\InternalAdminController;
use App\Http\Controllers\InternalAuditController;
use App\Http\Controllers\InternalDaemonController;
use App\Http\Controllers\InternalHubController;
use App\Http\Controllers\InternalSessionController;
use App\Http\Controllers\InternalUserController;
use App\Http\Controllers\LoginController;
use App\Http\Middleware\DaemonToken;
use App\Http\Middleware\InternalToken;
use App\Http\Middleware\ReadSession;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => 'ok');

// The login, public through the edge. The form and logout need a session, for the CSRF check.
Route::prefix('auth')->group(function () {
    Route::middleware('web')->group(function () {
        Route::get('login', [LoginController::class, 'form']);
        Route::post('login', [LoginController::class, 'login'])->middleware('throttle:30,1');
        Route::post('logout', [LoginController::class, 'logout']);
    });
    Route::any('required', [LoginController::class, 'required']);
});

// The hub only: the edge never routes /internal, and only the hub shares a network with this app besides Caddy.
// A browser's login, from the vinci_session cookie the hub passes on. The hub's token is checked before the session is
// read. Not the web group: ReadSession reads the session and never saves it (see there). Neither route writes the
// session: the password change deletes the other logins' rows itself and leaves the current one as it is.
Route::prefix('internal/session')->middleware([InternalToken::class, EncryptCookies::class, ReadSession::class, 'auth'])->group(function () {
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

// Each daemon's own rows, reached only with that daemon's token (through the hub's internal listener in an install).
Route::prefix('internal/daemon')->middleware(DaemonToken::class)->group(function () {
    Route::get('/', [Daemons::class, 'show']);
    Route::get('settings', [Settings::class, 'index']);
    Route::put('settings', [Settings::class, 'update']);
    Route::post('settings/ensure', [Settings::class, 'ensure']);
    Route::get('credentials', [Credentials::class, 'index']);
    Route::put('credentials', [Credentials::class, 'update']);
    Route::post('credentials/read', [Credentials::class, 'read']);
    Route::get('global', [GlobalSettings::class, 'index']);
    Route::post('global/credentials/read', [GlobalSettings::class, 'read']);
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
