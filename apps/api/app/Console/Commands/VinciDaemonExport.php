<?php

namespace App\Console\Commands;

use App\DaemonStore\DaemonBackup;
use App\Models\Daemon;
use Illuminate\Console\Command;
use RuntimeException;

// What `bun deploy.ts backup <id>` and the nightly run save next to a daemon's volume, with that daemon stopped: all of
// its rows, as JSON lines on stdout. Credentials stay encrypted with this install's API_APP_KEY.
class VinciDaemonExport extends Command
{
    protected $signature = 'vinci:daemon-export {slug}';

    protected $description = 'Write every row of one daemon to stdout, for its backup';

    public function handle(DaemonBackup $backup): int
    {
        $daemon = Daemon::query()->where('slug', $this->argument('slug'))->first();

        if ($daemon === null) {
            $this->getOutput()->getErrorStyle()->writeln('Supply the slug of a daemon.');

            return self::FAILURE;
        }

        $stdout = fopen('php://stdout', 'wb');

        try {
            $backup->export($daemon, fn (string $line) => fwrite($stdout, $line));
        } catch (RuntimeException $error) {
            $this->getOutput()->getErrorStyle()->writeln($error->getMessage());

            return self::FAILURE;
        } finally {
            fclose($stdout);
        }

        return self::SUCCESS;
    }
}
