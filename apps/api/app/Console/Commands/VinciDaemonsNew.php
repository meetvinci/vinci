<?php

namespace App\Console\Commands;

use App\Models\Daemon;
use Illuminate\Console\Command;

// `bun deploy.ts apply` names the people it gives a new, empty volume: the hub then makes each follow every global
// section, as if added in the panel, and clears the mark. Someone whose volume already existed is never named.
class VinciDaemonsNew extends Command
{
    protected $signature = 'vinci:daemons-new {slugs* : The people whose volume this apply created}';

    protected $description = 'Mark daemons whose volume is new, for the hub to make follow global settings';

    public function handle(): int
    {
        Daemon::query()->whereIn('slug', $this->argument('slugs'))->where('slug', '!=', Daemon::TEMPLATE)->whereNull('removed_at')->update(['is_new' => true]);

        return self::SUCCESS;
    }
}
