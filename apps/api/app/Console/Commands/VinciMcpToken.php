<?php

namespace App\Console\Commands;

use App\Models\OAuthUser;
use Illuminate\Console\Command;
use Laravel\Passport\ClientRepository;
use Symfony\Component\Console\Output\OutputInterface;

class VinciMcpToken extends Command
{
    protected $signature = 'vinci:mcp-token {email : Existing Vinci account} {name : A label for this job} {--revoke : Revoke every CLI token with this account and label}';

    protected $description = 'Issue or revoke a personal access token for unattended MCP calls';

    public function handle(ClientRepository $clients): int
    {
        $user = OAuthUser::where('email', strtolower(trim($this->argument('email'))))->first();
        $name = trim($this->argument('name'));
        if (!$user || $name === '' || mb_strlen($name) > 255) {
            $this->output->getErrorStyle()->writeln('Supply an existing account and a token label of 1 to 255 characters.');
            return self::FAILURE;
        }

        if ($this->option('revoke')) {
            $user->tokens()->where('client_id', $clients->personalAccessClient('oauth')->getKey())
                ->where('name', $name)->where('revoked', false)->update(['revoked' => true]);
            return self::SUCCESS;
        }

        if ($user->disabled_at !== null) {
            $this->output->getErrorStyle()->writeln('This account\'s login is turned off: enable the person first.');
            return self::FAILURE;
        }

        $token = $user->createToken($name, ['mcp:use']);
        $this->output->writeln($token->accessToken, OutputInterface::VERBOSITY_QUIET | OutputInterface::OUTPUT_RAW);
        return self::SUCCESS;
    }
}
