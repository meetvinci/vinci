<?php

namespace App\Http\Controllers;

use App\Accounts\Accounts;
use Illuminate\Http\JsonResponse;
use InvalidArgumentException;

// The hub's admin panel: a new password for someone's account, shown once.
class InternalUserController
{
    public function __construct(private readonly Accounts $accounts) {}

    public function password(string $email): JsonResponse
    {
        return $this->guard(function () use ($email) {
            $user = $this->accounts->find($email);

            return $user === null
                ? response()->json(['message' => 'No such account.'], 404)
                : response()->json(['password' => $this->accounts->resetPassword($user)]);
        });
    }

    private function guard(callable $action): JsonResponse
    {
        try {
            return $action();
        } catch (InvalidArgumentException $error) {
            return response()->json(['message' => $error->getMessage()], 422);
        }
    }
}
