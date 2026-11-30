<?php

namespace App\Console\Commands;

use App\Accounts\Accounts;
use App\Accounts\Admins;
use App\Accounts\Daemons;
use App\Models\Daemon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

// Gives an existing account its daemon, by hand: the first admin at install, and the development stack. The admin
// panel does the same through the hub.
class VinciDaemon extends Command
{
    protected $signature = 'vinci:daemon {slug : Names the containers and volumes: lowercase letters, digits and dashes} {email : An existing account} {--name= : The name shown for this person} {--advanced : Also show Models, chat settings and Sources} {--admin : Make the account an admin}';

    protected $description = 'Create or update the daemon of an account';

    public function handle(Accounts $accounts, Admins $admins, Daemons $daemons): int
    {
        $slug = $this->argument('slug');

        try {
            $user = $accounts->find($this->argument('email'));
        } catch (InvalidArgumentException) {
            $user = null;
        }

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

        DB::transaction(function () use ($slug, $user, $own, $admins, $daemons) {
            // Run again, it keeps the name and the advanced flag the admin panel may have changed since.
            $daemon = $own ?? new Daemon(['slug' => $slug, 'user_id' => $user->getKey(), 'name' => $user->name]);
            $daemon->fill([
                'is_enabled' => true,
                ...($this->option('name') === null ? [] : ['name' => $this->option('name')]),
                ...($this->option('advanced') ? ['is_advanced' => true] : []),
            ])->save();
            $daemons->login($user, true);

            if ($this->option('admin')) {
                $admins->add($user->email);
            }
        });

        $this->line("Daemon {$slug} belongs to {$user->email}.");

        return self::SUCCESS;
    }
}
