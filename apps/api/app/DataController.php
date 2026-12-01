<?php

namespace App;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Pagination\Paginator;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

abstract class DataController extends Controller
{
    public const KEY = 'regex:/^[a-z][a-z0-9_]{0,63}$/D';

    public const LOCK_NAME = 'vinci:data-model';

    public function callAction($method, $parameters)
    {
        foreach (['entry_id', 'relation_id'] as $parameter) {
            $id = request()->route($parameter);
            abort_if($id !== null && strlen($id) === 19 && strcmp($id, (string) PHP_INT_MAX) > 0, 404);
        }

        try {
            return DB::transaction(function () use ($method, $parameters) {
                if (in_array($method, ['index', 'show', 'query', 'read', 'readEntry'], true)) {
                    // Read metadata and its physical columns under the same schema version.
                    DB::statement('SELECT pg_advisory_xact_lock_shared(hashtext(?))', [self::LOCK_NAME]);
                } else {
                    // Schema edits, field patches and direct links share cross-table invariants.
                    DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [self::LOCK_NAME]);
                }

                return parent::callAction($method, $parameters);
            });
        } catch (UniqueConstraintViolationException) {
            abort(409, 'Value conflicts with an existing unique key.');
        }
    }

    protected function page(Paginator $page): array
    {
        return ['data' => $page->items(), 'page' => $page->currentPage(),
            'next_page' => $page->hasMorePages() ? $page->currentPage() + 1 : null];
    }

    protected function objectInput(Request $request, string $key): object
    {
        // Decode objects as objects, preserving empty objects and numeric keys inside free-form JSON.
        $body = json_decode($request->getContent());
        if (! is_object($body) || ! property_exists($body, $key)) {
            abort_if($request->has($key), 422, "Send $key in a JSON object.");

            return (object) [];
        }
        abort_unless(is_object($body->$key), 422, "$key must be an object.");

        return $body->$key;
    }

    protected function table(string $key): object
    {
        return DB::table('tables')->where('table_key', $key)->firstOrFail();
    }
}
