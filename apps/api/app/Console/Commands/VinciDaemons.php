<?php

namespace App\Console\Commands;

use App\Models\Daemon;
use Illuminate\Console\Command;
use Symfony\Component\Console\Output\OutputInterface;

// What `bun deploy.ts apply` and the development stack render the per-person containers from. The output holds
// every daemon's token: it goes to the caller's stdout and nowhere else.
class VinciDaemons extends Command
{
    protected $signature = 'vinci:daemons';

    protected $description = 'Print every daemon as JSON, with its person and its daemon token';

    public function handle(): int
    {
        $daemons = Daemon::query()->with('user')->whereNull('removed_at')->orderBy('created_at')->orderBy('slug')->get()
            ->map(fn (Daemon $daemon) => [
                'id' => $daemon->id,
                'slug' => $daemon->slug,
                'name' => $daemon->name,
                'email' => $daemon->user?->email,
                'enabled' => $daemon->is_enabled,
                'advanced' => $daemon->is_advanced,
                'admin' => (bool) $daemon->user?->can('admin'),
                'daemon_token' => $daemon->is_enabled ? $daemon->daemonToken() : null,
            ]);

        $this->output->writeln(json_encode(['daemons' => $daemons], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES), OutputInterface::VERBOSITY_QUIET | OutputInterface::OUTPUT_RAW);

        return self::SUCCESS;
    }
}
