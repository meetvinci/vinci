<?php

namespace App\DaemonStore;

use App\Http\Middleware\DaemonToken;
use App\Models\Daemon;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

// A daemon's own rows. Each request is one transaction that holds that daemon's lock, so a daemon's writes apply
// one at a time and what it does in one call (redeem a grant, arrange its bots) is atomic. Every query starts from
// rows(), which is scoped to the daemon the token named: no route takes a daemon from its input.
abstract class DaemonStore extends Controller
{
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

    // A settings or credentials write carries the section modes the daemon read with its rows. Under this daemon's lock,
    // a write with other modes than the stored ones is refused (412) and changes nothing: an override may have copied the
    // global values into the daemon's own rows since, so the daemon reads them again and repeats the write.
    protected function requireSameModes(Request $request): void
    {
        $sent = $request->validate(['modes' => ['sometimes', 'array', 'max:20'], 'modes.*' => ['string', 'max:100']])['modes'] ?? null;

        if ($sent === null) {
            return;
        }

        $stored = collect(GlobalSettings::modes($this->daemon()->id))->map(fn (string $mode, string $section) => "{$section}:{$mode}")->sort()->values()->all();

        abort_if(collect($sent)->sort()->values()->all() !== $stored, 412);
    }

    /** @param array<string, mixed> $values */
    protected function owned(array $values): array
    {
        return ['daemon_id' => $this->daemon()->id, ...$values];
    }
}
