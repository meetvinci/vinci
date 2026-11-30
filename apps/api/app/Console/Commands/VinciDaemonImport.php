<?php

namespace App\Console\Commands;

use App\DaemonStore\DaemonBackup;
use App\Models\Daemon;
use Illuminate\Console\Command;
use Illuminate\Database\QueryException;
use JsonException;
use RuntimeException;

// What `bun deploy.ts restore <id>` loads, with that daemon stopped: an export of the same slug on stdin replaces all of
// that daemon's rows at once, or nothing changes. Prints what it restored as JSON; refusals go to stderr.
class VinciDaemonImport extends Command
{
    protected $signature = 'vinci:daemon-import {slug}';

    protected $description = 'Replace every row of one daemon with an export read from stdin';

    public function handle(DaemonBackup $backup): int
    {
        $daemon = Daemon::query()->where('slug', $this->argument('slug'))->first();

        if ($daemon === null) {
            return $this->refuse('Supply the slug of a daemon.');
        }

        $stdin = fopen('php://stdin', 'rb');

        try {
            $result = $backup->import($daemon, (function () use ($stdin) {
                while (($line = fgets($stdin)) !== false) {
                    yield $line;
                }
            })());
        } catch (JsonException) {
            return $this->refuse('A line of the input is not JSON: this is not an export of daemon rows. Nothing was changed.');
        } catch (QueryException $error) {
            // Without the statement: its bindings hold the rows.
            return $this->refuse("The database refused a row of this export (SQLSTATE {$error->getCode()}). Nothing was changed.");
        } catch (RuntimeException $error) {
            return $this->refuse($error->getMessage());
        } finally {
            fclose($stdin);
        }

        $this->getOutput()->writeln(json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));

        return self::SUCCESS;
    }

    private function refuse(string $message): int
    {
        $this->getOutput()->getErrorStyle()->writeln($message);

        return self::FAILURE;
    }
}
