<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Laravel\Passport\Client;
use Laravel\Passport\AuthCode;
use Laravel\Passport\Token;
use Laravel\Passport\RefreshToken;

class ConnectedAppsController
{
    public function index(Request $request)
    {
        $clients = Client::whereIn('id', Token::where('user_id', $request->user()->id)
            ->where('revoked', false)->select('client_id'))->orderBy('name')->get();
        return response()->view('connected-apps', compact('clients'))->header('Cache-Control', 'no-store');
    }

    public function destroy(Request $request, string $client)
    {
        DB::transaction(function () use ($request, $client) {
            AuthCode::where('user_id', $request->user()->id)->where('client_id', $client)->update(['revoked' => true]);
            $tokens = Token::where('user_id', $request->user()->id)->where('client_id', $client);
            RefreshToken::whereIn('access_token_id', (clone $tokens)->select('id'))->update(['revoked' => true]);
            $tokens->update(['revoked' => true]);
        });
        return redirect('/oauth/apps');
    }
}
