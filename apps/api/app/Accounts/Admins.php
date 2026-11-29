<?php

namespace App\Accounts;

use App\Models\User;
use Illuminate\Support\Facades\DB;

// Who may use the admin panel: accounts with is_admin, with or without a daemon of their own. There is always one.
class Admins
{
    public function __construct(private readonly Accounts $accounts, private readonly Daemons $daemons) {}

    /** @return list<string> */
    public function list(): array
    {
        return User::query()->where('is_admin', true)->orderBy('email')->pluck('email')->all();
    }

    /**
     * An admin keeps their login while their daemon is disabled. A new email gets an account with a random password.
     *
     * @return array{created: bool, password?: string}
     */
    public function add(string $email): array
    {
        return DB::transaction(function () use ($email) {
            $account = $this->accounts->ensure($email, null);
            $user = $this->accounts->find($email);
            $user->forceFill(['is_admin' => true])->save();
            $this->accounts->enable($user);

            return $account;
        });
    }

    // An admin without a daemon loses their account; one whose daemon is disabled loses their login.
    public function remove(string $email): ?string
    {
        return DB::transaction(function () use ($email) {
            $admins = User::query()->where('is_admin', true)->lockForUpdate()->pluck('email');
            $email = Accounts::normalize($email);

            if (! $admins->contains($email)) {
                return 'not_admin';
            }

            if ($admins->count() === 1) {
                return 'last_admin';
            }

            $user = $this->accounts->find($email);
            $user->forceFill(['is_admin' => false])->save();
            $daemon = $user->daemon;

            if ($daemon === null) {
                $this->accounts->delete($email);
            } else {
                $this->daemons->login($user, $daemon->is_enabled);
            }

            return null;
        });
    }
}
