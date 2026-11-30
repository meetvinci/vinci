<?php

namespace App\Accounts;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Laravel\Passport\AuthCode;
use Laravel\Passport\RefreshToken;
use Laravel\Passport\Token;

// A user's OAuth logins: the access tokens of MCP clients and the CLI, their refresh tokens and unused authorization
// codes. Every request checks its token's row, so a revoked token is refused on its next call and its refresh token on
// the next refresh.
class Tokens
{
    // All of this user's, or only one client's (Disconnect on the connected-apps page).
    public function revoke(User $user, ?string $client = null): void
    {
        $theirs = fn ($query) => $query->where('user_id', $user->getKey())->when($client !== null, fn ($query) => $query->where('client_id', $client));

        DB::transaction(function () use ($theirs) {
            AuthCode::query()->where($theirs)->where('revoked', false)->update(['revoked' => true]);
            $tokens = Token::query()->where($theirs);
            RefreshToken::query()->whereIn('access_token_id', (clone $tokens)->select('id'))->where('revoked', false)->update(['revoked' => true]);
            $tokens->where('revoked', false)->update(['revoked' => true]);
        });
    }
}
