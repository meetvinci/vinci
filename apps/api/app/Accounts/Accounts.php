<?php

namespace App\Accounts;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

// The people who can log in. The hub's admin panel and `php artisan vinci:user` change them; passwords are made here,
// random, and shown once. A new password, a removed account or a turned-off login ends the user's logins: their login
// sessions and their OAuth tokens.
class Accounts
{
    public function __construct(private readonly Sessions $sessions, private readonly Tokens $tokens) {}

    public static function normalize(string $email): string
    {
        $email = Str::lower(trim($email));

        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw new InvalidArgumentException('Not an email address.');
        }

        return $email;
    }

    public function find(string $email): ?User
    {
        return User::query()->where('email', self::normalize($email))->first();
    }

    /** @return array{created: bool, password?: string} */
    public function ensure(string $email, ?string $name): array
    {
        $email = self::normalize($email);
        $user = $this->find($email);

        if ($user !== null) {
            if ($name !== null) {
                $user->update(['name' => $name]);
            }

            return ['created' => false];
        }

        $password = self::password();
        User::query()->create(['email' => $email, 'name' => $name, 'password' => $password]);

        return ['created' => true, 'password' => $password];
    }

    public function resetPassword(User $user): string
    {
        $password = self::password();
        DB::transaction(function () use ($user, $password) {
            $user->update(['password' => $password]);
            $this->endLogins($user);
        });

        return $password;
    }

    // The user's own change: their other login sessions and all their OAuth tokens end; the session they changed it
    // from stays.
    public function changePassword(User $user, string $password, string $currentSession): void
    {
        DB::transaction(function () use ($user, $password, $currentSession) {
            $user->update(['password' => $password]);
            $this->endLogins($user, $currentSession);
        });
    }

    // A disabled person keeps their account, password and data but has no login: `disabled_at` is set, every login
    // session is deleted, their OAuth tokens are revoked, and the login page refuses them as it refuses a wrong password.
    // Run again, it ends what is left, so a login made while the person was being disabled ends too.
    public function disable(User $user): bool
    {
        $isChange = $user->disabled_at === null;

        DB::transaction(function () use ($user, $isChange) {
            if ($isChange) {
                $user->update(['disabled_at' => now()]);
            }

            $this->endLogins($user);
        });

        return $isChange;
    }

    // Their old password works again; ended logins stay ended.
    public function enable(User $user): bool
    {
        if ($user->disabled_at === null) {
            return false;
        }

        $user->update(['disabled_at' => null]);

        return true;
    }

    public function delete(string $email): bool
    {
        $user = $this->find($email);

        if ($user === null) {
            return false;
        }

        // The token rows keep the user's id: revoked, a refresh cannot issue a new token for a removed user.
        return DB::transaction(function () use ($user) {
            $this->endLogins($user);

            return $user->delete();
        });
    }

    // Every login session but the one in $keepSession, and every OAuth token.
    private function endLogins(User $user, ?string $keepSession = null): void
    {
        $this->sessions->endAll($user, $keepSession);
        $this->tokens->revoke($user);
    }

    private static function password(): string
    {
        return Str::password(20, symbols: false);
    }
}
