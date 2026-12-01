<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Laravel\Passport\ClientRepository;
use Symfony\Component\Console\Output\OutputInterface;

class VinciMcpToken extends Command
{
    protected $signature = 'vinci:mcp-token {email : Existing Vinci account} {name : A label for this job} {--revoke : Revoke every CLI token with this account and label}';

    protected $description = 'Issue or revoke a personal access token for unattended MCP calls';

    public function handle(ClientRepository $clients): int
    {
        $user = User::where('email', strtolower(trim($this->argument('email'))))->first();
        $name = trim($this->argument('name'));
        if (! $user || $name === '' || mb_strlen($name) > 255) {
            $this->output->getErrorStyle()->writeln('Supply an existing account and a token label of 1 to 255 characters.');

            return self::FAILURE;
        }

        if ($this->option('revoke')) {
            $user->tokens()->where('client_id', $clients->personalAccessClient('users')->getKey())
                ->where('name', $name)->where('revoked', false)->update(['revoked' => true]);

            return self::SUCCESS;
        }

        // /mcp serves only a user: a token for anyone else would be refused on every call.
        if (! $user->can('user')) {
            $this->output->getErrorStyle()->writeln('This account has no active personal space, which /mcp needs: add it as a user or turn its personal space on first.');

            return self::FAILURE;
        }

        $token = $user->createToken($name, ['mcp:use']);
        $this->output->writeln($token->accessToken, OutputInterface::VERBOSITY_QUIET | OutputInterface::OUTPUT_RAW);

        return self::SUCCESS;
    }
}
