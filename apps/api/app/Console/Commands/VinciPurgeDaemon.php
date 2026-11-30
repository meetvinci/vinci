<?php

namespace App\Console\Commands;

use App\Models\Daemon;
use Illuminate\Console\Command;

// The last step of `bun deploy.ts purge`, once a removed person's volumes and files are gone: their row goes, and with
// it everything stored for that daemon. Its slug is free again.
class VinciPurgeDaemon extends Command
{
    protected $signature = 'vinci:purge-daemon {slug}';

    protected $description = 'Delete the row of a removed daemon';

    public function handle(): int
    {
        $slug = $this->argument('slug');
        $daemon = Daemon::query()->where('slug', $slug)->first();

        if ($slug === Daemon::TEMPLATE || ($daemon !== null && $daemon->removed_at === null)) {
            $this->error('Supply the slug of a removed daemon.');

            return self::FAILURE;
        }

        $daemon?->delete();

        return self::SUCCESS;
    }
}
