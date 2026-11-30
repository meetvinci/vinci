<?php

namespace App\DaemonStore;

use App\Http\Middleware\DaemonToken;
use App\Models\Daemon;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

// A daemon's own rows. Each request is one transaction that holds that daemon's lock, so a daemon's writes apply
// one at a time and what it does in one call (redeem a grant, arrange its bots) is atomic. Every query starts from
// rows(), which is scoped to the daemon the token named: no route takes a daemon from its input.
abstract class DaemonStore extends Controller
{
    public const UUID = 'uuid';

    public const MS = ['integer', 'min:0'];

    public function callAction($method, $parameters)
    {
        try {
            return DB::transaction(function () use ($method, $parameters) {
                DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', ['vinci:daemon:'.$this->daemon()->id]);

                return parent::callAction($method, $parameters);
            });
        } catch (UniqueConstraintViolationException) {
            abort(409);
        }
    }

    protected function daemon(): Daemon
    {
        return request()->attributes->get(DaemonToken::ATTRIBUTE);
    }

    protected function rows(string $table): Builder
    {
        return DB::table($table)->where("{$table}.daemon_id", $this->daemon()->id);
    }

    /** @param array<string, mixed> $values */
    protected function owned(array $values): array
    {
        return ['daemon_id' => $this->daemon()->id, ...$values];
    }
}
