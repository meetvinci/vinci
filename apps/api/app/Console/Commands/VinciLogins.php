<?php

namespace App\Console\Commands;

use App\Accounts\Accounts;
use Illuminate\Console\Command;
use InvalidArgumentException;
use Symfony\Component\Console\Output\OutputInterface;

// `bun deploy.ts apply` runs it with every person in users.yaml, so the admin panel and an apply by hand turn logins
// off and on the same way. An email without an account, and an account not named, stay as they are.
class VinciLogins extends Command
{
    protected $signature = 'vinci:logins {--enable=* : An email that may log in} {--disable=* : An email whose login is turned off}';

    protected $description = 'Turn login accounts on or off; turning one off ends every login it has';

    public function handle(Accounts $accounts): int
    {
        try {
            $enable = array_map(Accounts::normalize(...), $this->option('enable'));
            $disable = array_map(Accounts::normalize(...), $this->option('disable'));
        } catch (InvalidArgumentException $error) {
            $this->output->getErrorStyle()->writeln($error->getMessage(), OutputInterface::VERBOSITY_QUIET);

            return self::FAILURE;
        }

        $both = array_intersect($enable, $disable);

        if ($both !== []) {
            $this->output->getErrorStyle()->writeln('Both enabled and disabled: '.implode(', ', $both).'.', OutputInterface::VERBOSITY_QUIET);

            return self::FAILURE;
        }

        foreach ($disable as $email) {
            $user = $accounts->find($email);

            if ($user !== null && $accounts->disable($user)) {
                $this->line("Turned off the login of {$email}.");
            }
        }

        foreach ($enable as $email) {
            $user = $accounts->find($email);

            if ($user !== null && $accounts->enable($user)) {
                $this->line("Turned on the login of {$email}.");
            }
        }

        return self::SUCCESS;
    }
}
