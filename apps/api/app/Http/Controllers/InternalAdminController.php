<?php

namespace App\Http\Controllers;

use App\Accounts\Admins;
use Illuminate\Http\JsonResponse;
use InvalidArgumentException;

// The hub's admin panel: who may use it.
class InternalAdminController
{
    public function __construct(private readonly Admins $admins) {}

    public function index(): JsonResponse
    {
        return response()->json(['admins' => $this->admins->list()]);
    }

    public function put(string $email): JsonResponse
    {
        try {
            return response()->json($this->admins->add($email));
        } catch (InvalidArgumentException $error) {
            return response()->json(['message' => $error->getMessage()], 422);
        }
    }

    public function delete(string $email): JsonResponse
    {
        try {
            $refusal = $this->admins->remove($email);
        } catch (InvalidArgumentException $error) {
            return response()->json(['message' => $error->getMessage()], 422);
        }

        return match ($refusal) {
            null => response()->json(['removed' => true]),
            'not_admin' => response()->json(['error' => $refusal], 404),
            default => response()->json(['error' => $refusal], 409),
        };
    }
}
