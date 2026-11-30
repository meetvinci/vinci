<?php

namespace App\Console\Commands;

use App\Accounts\Accounts;
use App\Accounts\Admins;
use Illuminate\Console\Command;
use InvalidArgumentException;
use Symfony\Component\Console\Output\OutputInterface;

// Makes an existing account an admin, or takes that away, as the admin panel does: for an admin without a daemon set
// up by hand, and the development stack. The last admin stays.
class VinciAdmin extends Command
{
    protected $signature = 'vinci:admin {email : An existing account} {--remove : No longer an admin}';

    protected $description = 'Make an account an admin of the install, or no longer one';

    public function handle(Accounts $accounts, Admins $admins): int
    {
        try {
            $email = Accounts::normalize($this->argument('email'));
        } catch (InvalidArgumentException $error) {
            $this->output->getErrorStyle()->writeln($error->getMessage(), OutputInterface::VERBOSITY_QUIET);

            return self::FAILURE;
        }

        if ($accounts->find($email) === null) {
            $this->error("No account {$email}: create it with vinci:user first.");

            return self::FAILURE;
        }

        if (! $this->option('remove')) {
            $admins->add($email);
            $this->line("{$email} is an admin.");

            return self::SUCCESS;
        }

        $refusal = $admins->remove($email);

        if ($refusal !== null) {
            $this->error($refusal === 'last_admin' ? "{$email} is the last admin." : "{$email} is no admin.");

            return self::FAILURE;
        }

        $this->line("{$email} is no longer an admin.");

        return self::SUCCESS;
    }
}
