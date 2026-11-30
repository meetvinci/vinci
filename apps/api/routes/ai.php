<?php

use App\Mcp\DataServer;
use App\Http\Controllers\ConnectedAppsController;
use Illuminate\Support\Facades\Route;
use Laravel\Mcp\Facades\Mcp;
use Laravel\Mcp\Server\Registrar;
use Laravel\Passport\Http\Middleware\CheckToken;

Route::middleware('throttle:60,1')->group(fn () => Mcp::oauthRoutes());
Mcp::web('/mcp', DataServer::class)->middleware(['auth:api', CheckToken::using(Registrar::OAUTH_SCOPE)]);

Mcp::web('/internal/mcp', DataServer::class)->middleware('auth:daemon');

Route::middleware(['web', 'auth'])->group(function () {
    Route::get('/oauth/apps', [ConnectedAppsController::class, 'index']);
    Route::delete('/oauth/apps/{client}', [ConnectedAppsController::class, 'destroy'])->whereUuid('client');
});
