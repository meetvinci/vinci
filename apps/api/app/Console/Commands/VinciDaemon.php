<?php

namespace App\Console\Commands;

use App\Accounts\Accounts;
use App\Models\Daemon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

// Gives an existing account its daemon, by hand: the first admin at install, and the development stack. The admin
// panel does the same through the hub.
class VinciDaemon extends Command
{
    protected $signature = 'vinci:daemon {slug : Names the containers and volumes: lowercase letters, digits and dashes} {email : An existing account} {--name= : The name shown for this person} {--advanced : Also show Models, chat settings and Sources} {--admin : Make the account an admin}';

    protected $description = 'Create or update the daemon of an account';

    public function handle(Accounts $accounts): int
    {
        $slug = $this->argument('slug');
        $user = $accounts->find($this->argument('email'));

        if (! preg_match(Daemon::SLUG, $slug) || $slug === Daemon::TEMPLATE || $user === null) {
            $this->error('Supply a daemon slug (not template) and the email of an existing account.');

            return self::FAILURE;
        }

        $own = Daemon::query()->where('user_id', $user->getKey())->first();
        if ($own !== null && $own->slug !== $slug) {
            $this->error("{$user->email} already has the daemon {$own->slug}: a slug names its volumes and never moves.");

            return self::FAILURE;
        }

        $taken = Daemon::query()->where('slug', $slug)->first();
        if ($taken !== null && $taken->user_id !== $user->getKey()) {
            $this->error("The daemon {$slug} belongs to someone else, or to a removed person: purge it first.");

            return self::FAILURE;
        }

        DB::transaction(function () use ($slug, $user) {
            Daemon::query()->updateOrCreate(['user_id' => $user->getKey()], [
                'slug' => $slug,
                'name' => $this->option('name') ?? $user->name,
                'is_enabled' => true,
                'is_advanced' => (bool) $this->option('advanced'),
                'removed_at' => null,
            ]);

            if ($this->option('admin')) {
                $user->forceFill(['is_admin' => true])->save();
            }
        });

        $this->line("Daemon {$slug} belongs to {$user->email}.");

        return self::SUCCESS;
    }
}
