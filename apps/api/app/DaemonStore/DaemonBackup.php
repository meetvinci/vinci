<?php

namespace App\DaemonStore;

use App\Models\Daemon;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use RuntimeException;

// One daemon's rows as a file, for `bun deploy.ts backup <id>` and `restore <id>`: JSON lines, a header naming the
// daemon, then one line per row, then an end line with the count, so a cut-off file is refused. Credentials stay the
// ciphertext the API wrote: they decrypt only on an install with the same API_APP_KEY. The daemon must be stopped for
// both, since it caches its rows in memory.
class DaemonBackup
{
    public const FORMAT = 'vinci-daemon-rows';

    private const VERSION = 1;

    // Every table with a daemon_id column, in the order an import fills them (a row after the rows it points at), with
    // telemetry: it is what the daemon's history shows and a few MB at most next to the Pi stores in the volume.
    private const RESTORED = [
        'daemon_settings',
        'daemon_credentials',
        'daemon_devices',
        'daemon_pairing_grants',
        'daemon_bots',
        'daemon_bot_starts',
        'daemon_sidebar_sections',
        'daemon_bot_preferences',
        'daemon_telemetry_spans',
        'daemon_telemetry_metrics',
    ];

    // Tables with a daemon_id that a restore leaves as they are now. The hub owns the global settings modes and keeps
    // them in memory; a restored daemon keeps today's, as a restore always did.
    private const KEPT = ['daemon_sections'];

    private const BATCH = 500;

    private const SERVER_ID = 'server.id';

    // Fails when the schema has a table with a daemon_id this class does not handle, or lost one it names, so a new
    // daemon_* table is never silently left out of backups.
    private static function assertCovered(): void
    {
        $found = collect(DB::select("SELECT table_schema, table_name FROM information_schema.columns WHERE column_name = 'daemon_id' AND table_schema NOT IN ('pg_catalog', 'information_schema')"))
            ->map(fn (object $column) => $column->table_schema === 'public' ? $column->table_name : "{$column->table_schema}.{$column->table_name}");
        $known = collect([...self::RESTORED, ...self::KEPT]);
        $unhandled = $found->diff($known);
        $gone = $known->diff($found);

        if ($unhandled->isNotEmpty() || $gone->isNotEmpty()) {
            throw new RuntimeException('A daemon backup does not cover this database: '.collect([
                $unhandled->isEmpty() ? null : "{$unhandled->implode(', ')} has a daemon_id column but is not handled",
                $gone->isEmpty() ? null : "{$gone->implode(', ')} is handled but has no daemon_id column",
            ])->filter()->implode('; ').'. List each table with a daemon_id in App\DaemonStore\DaemonBackup.');
        }
    }

    /** @param callable(string): void $write receives one line at a time, newline included */
    public function export(Daemon $daemon, callable $write): void
    {
        self::assertCovered();

        DB::transaction(function () use ($daemon, $write) {
            // One snapshot across every table.
            DB::statement('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
            $count = 0;

            $write(self::line([
                'format' => self::FORMAT,
                'version' => self::VERSION,
                'slug' => $daemon->slug,
                'daemon_id' => $daemon->id,
                'exported_at' => now()->toIso8601ZuluString(),
                'tables' => self::RESTORED,
                'credentials' => 'Encrypted with the API_APP_KEY of the install that wrote them: they restore only onto an install with the same key.',
            ]));

            foreach (self::RESTORED as $table) {
                // A server-side cursor: telemetry never has to fit in memory.
                DB::statement("DECLARE daemon_rows NO SCROLL CURSOR FOR SELECT * FROM {$table} WHERE daemon_id = ".DB::getPdo()->quote($daemon->id));

                while (($rows = DB::select('FETCH '.self::BATCH.' FROM daemon_rows')) !== []) {
                    foreach ($rows as $row) {
                        unset($row->daemon_id);
                        $write(self::line(['table' => $table, 'row' => $row]));
                        $count++;
                    }
                }

                DB::statement('CLOSE daemon_rows');
            }

            $write(self::line(['end' => true, 'rows' => $count]));
        });
    }

    // Replaces every row of the daemon in RESTORED with the file's, in one transaction: on any refusal nothing changed.
    // The file must name the same slug; its daemon_id may differ (a purged slug made again). The pin follows the
    // restored server.id, since the daemon answers the hub with it.
    /**
     * @param iterable<string> $lines
     * @return array{rows: array<string, int>, pin: 'kept'|'changed'|'cleared'}
     */
    public function import(Daemon $daemon, iterable $lines): array
    {
        self::assertCovered();

        return DB::transaction(function () use ($daemon, $lines) {
            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', ['vinci:daemon:'.$daemon->id]);

            $header = null;
            $end = null;
            $counts = array_fill_keys(self::RESTORED, 0);
            $order = 0;
            $batch = [];
            $batchTable = null;

            foreach ($lines as $number => $text) {
                if (trim($text) === '') {
                    continue;
                }

                if ($end !== null) {
                    throw new RuntimeException('The file goes on after its end line: it is not one export.');
                }

                $line = json_decode($text, true, 512, JSON_THROW_ON_ERROR);

                if (! is_array($line)) {
                    throw new RuntimeException('Line '.($number + 1).' is not an object: this is not an export of daemon rows.');
                }

                if ($header === null) {
                    $header = $this->header($daemon, $line);

                    foreach (array_reverse(self::RESTORED) as $table) {
                        DB::table($table)->where('daemon_id', $daemon->id)->delete();
                    }

                    continue;
                }

                if (($line['end'] ?? false) === true) {
                    $end = $line;

                    continue;
                }

                $table = $line['table'] ?? null;
                $position = array_search($table, self::RESTORED, true);

                if ($position === false || ! is_array($line['row'] ?? null) || $position < $order) {
                    throw new RuntimeException('Line '.($number + 1).' is not a row of a daemon table in export order.');
                }

                if ($batchTable !== $table) {
                    $this->insert($batchTable, $batch);
                    $batch = [];
                    $batchTable = $table;
                    $order = $position;
                }

                // A float bound as is goes through PHP's 14-digit string cast; json_encode keeps every digit. The daemon
                // comes last, so no row in the file can name another.
                $batch[] = [...array_map(fn (mixed $value) => is_float($value) ? json_encode($value) : $value, $line['row']), 'daemon_id' => $daemon->id];
                $counts[$table]++;

                if (count($batch) === self::BATCH) {
                    $this->insert($table, $batch);
                    $batch = [];
                }
            }

            $this->insert($batchTable, $batch);

            if ($header === null || $end === null || ($end['rows'] ?? null) !== array_sum($counts)) {
                throw new RuntimeException('The file is cut off or incomplete: it has no header, no end line or fewer rows than its end line says.');
            }

            $this->checkCredentials($daemon);

            return ['rows' => $counts, 'pin' => $this->repin($daemon)];
        });
    }

    /** @param array<string, mixed> $line */
    private function header(Daemon $daemon, array $line): array
    {
        if (($line['format'] ?? null) !== self::FORMAT || ($line['version'] ?? null) !== self::VERSION) {
            throw new RuntimeException('This is not an export of daemon rows this API can read.');
        }

        $slug = $line['slug'] ?? null;

        if ($slug !== $daemon->slug) {
            throw new RuntimeException('This export holds the rows of '.(is_string($slug) ? $slug : 'no daemon').", not of {$daemon->slug}: nothing was changed.");
        }

        return $line;
    }

    /** @param list<array<string, mixed>> $rows */
    private function insert(?string $table, array $rows): void
    {
        if ($table === null || $rows === []) {
            return;
        }

        try {
            DB::table($table)->insert($rows);
        } catch (UniqueConstraintViolationException) {
            throw new RuntimeException("A row of {$table} in this export is already stored for another daemon: nothing was changed.");
        }
    }

    // One restored credential must decrypt, or the export was written by an install with another key and every secret
    // in it is unreadable here.
    private function checkCredentials(Daemon $daemon): void
    {
        $sample = DB::table('daemon_credentials')->where('daemon_id', $daemon->id)->orderBy('key')->value('value');

        if ($sample === null) {
            return;
        }

        try {
            Crypt::decryptString($sample);
        } catch (DecryptException) {
            throw new RuntimeException('The credentials in this export do not decrypt with this install\'s API_APP_KEY: they were written by an install with another key. Restore it onto an install with the API_APP_KEY it was made with. Nothing was changed.');
        }
    }

    // The hub refuses a daemon that answers with a server ID other than its pin, and the restored daemon answers with
    // the restored server.id; without one it makes a new one, which the hub pins on first contact.
    private function repin(Daemon $daemon): string
    {
        $restored = DB::table('daemon_settings')->where('daemon_id', $daemon->id)->where('key', self::SERVER_ID)->value('value');

        if ($restored === $daemon->server_id) {
            return 'kept';
        }

        try {
            $daemon->update(['server_id' => $restored]);
        } catch (UniqueConstraintViolationException) {
            throw new RuntimeException('The server ID in this export is pinned to another daemon: nothing was changed.');
        }

        return $restored === null ? 'cleared' : 'changed';
    }

    /** @param array<string, mixed> $value */
    private static function line(array $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION)."\n";
    }
}
