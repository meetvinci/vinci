<?php

namespace App\Http\Controllers;

use App\Accounts\Daemons;
use App\Models\Daemon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// The hub's admin panel: the people of the install, each an account with a daemon. The hub decides the slug and asks
// the provisioner to apply each change; this keeps the list and the logins that follow from it.
class InternalDaemonController
{
    private const NAME = ['string', 'min:1', 'max:100', 'regex:/^\P{Cc}+$/u'];

    public function __construct(private readonly Daemons $daemons) {}

    // Every row, removed people's too: their slugs stay taken until their daemon is purged.
    public function index(): JsonResponse
    {
        return response()->json(['daemons' => $this->daemons->list()]);
    }

    public function store(Request $request): JsonResponse
    {
        ['slug' => $slug, 'name' => $name, 'email' => $email] = $request->validate([
            'slug' => ['required', 'string', 'regex:'.Daemon::SLUG, 'not_in:'.Daemon::TEMPLATE],
            'name' => ['required', ...self::NAME],
            'email' => ['required', 'string', 'email', 'max:254'],
        ]);
        $created = $this->daemons->create($slug, $name, $email);

        return response()->json($created, isset($created['error']) ? 409 : 201);
    }

    public function update(Request $request, string $slug): JsonResponse
    {
        $changes = $request->validate([
            'name' => ['sometimes', ...self::NAME],
            'enabled' => ['sometimes', 'boolean'],
            'advanced' => ['sometimes', 'boolean'],
        ]);
        $daemon = $this->daemons->find($slug);

        return $daemon === null
            ? response()->json(['error' => 'not_found'], 404)
            : response()->json(['daemon' => Daemons::shown($this->daemons->update($daemon, $changes))]);
    }

    public function destroy(string $slug): JsonResponse
    {
        $daemon = $this->daemons->find($slug);

        if ($daemon === null) {
            return response()->json(['error' => 'not_found'], 404);
        }

        $this->daemons->remove($daemon);

        return response()->json(['removed' => true]);
    }

    // The provisioner could not apply a new person: they are removed (the slug stays taken until purge), and their
    // account goes when this create made it.
    public function undo(Request $request, string $slug): JsonResponse
    {
        $withAccount = $request->validate(['account' => ['required', 'boolean']])['account'];
        $daemon = $this->daemons->find($slug);

        if ($daemon === null) {
            return response()->json(['error' => 'not_found'], 404);
        }

        $this->daemons->undo($daemon, $withAccount);

        return response()->json(['undone' => true]);
    }
}
