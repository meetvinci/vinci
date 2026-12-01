<?php

namespace App\Http\Controllers;

use App\Accounts\Tokens;
use Illuminate\Http\Request;
use Laravel\Passport\Client;
use Laravel\Passport\Token;

class ConnectedAppsController
{
    public function index(Request $request)
    {
        $clients = Client::whereIn('id', Token::where('user_id', $request->user()->id)
            ->where('revoked', false)->select('client_id'))->orderBy('name')->get();

        return response()->view('connected-apps', compact('clients'))->header('Cache-Control', 'no-store');
    }

    public function destroy(Request $request, Tokens $tokens, string $client)
    {
        $tokens->revoke($request->user(), $client);

        return redirect('/oauth/apps');
    }
}
