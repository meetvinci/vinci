<?php

use App\Mcp\DataServer;
use App\Http\Controllers\ConnectedAppsController;
use Illuminate\Support\Facades\Route;
use Laravel\Mcp\Facades\Mcp;

Route::middleware('throttle:60,1')->group(fn () => Mcp::oauthRoutes());
Mcp::web('/mcp', DataServer::class)->middleware('auth:api');

Mcp::web('/internal/mcp', DataServer::class)->middleware('auth:daemon');

Route::middleware(['web', 'auth'])->group(function () {
    Route::get('/oauth/apps', [ConnectedAppsController::class, 'index']);
    Route::delete('/oauth/apps/{client}', [ConnectedAppsController::class, 'destroy'])->whereUuid('client');
});
