<?php

namespace App\Accounts;

use App\Models\Daemon;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

// The people of the install: each is an account with a daemon. The hub's admin panel changes them and then has the
// provisioner apply the change. Logins follow the daemon: disabling a person ends every login they have and the login
// page refuses them, removing them deletes their account. An admin keeps their account and login either way.
class Daemons
{
    public function __construct(private readonly Accounts $accounts) {}

    /** @return list<array{slug: string, name: ?string, email: ?string, enabled: bool, advanced: bool, removed: bool, new: bool}> */
    public function list(): array
    {
        return Daemon::query()->with('user')->orderBy('created_at')->orderBy('slug')->get()
            ->map(fn (Daemon $daemon) => self::shown($daemon))->all();
    }

    // A person's daemon, or null for the template, a removed person or a slug nobody has.
    public function find(string $slug): ?Daemon
    {
        return $slug === Daemon::TEMPLATE ? null : Daemon::query()->with('user')->where('slug', $slug)->whereNull('removed_at')->first();
    }

    /**
     * A new person: their account, made with a random password unless the email already has one (an admin), and their
     * daemon. A slug is never handed out twice while its row exists, which a removed person's does until it is purged.
     *
     * @return array{error: string}|array{daemon: array<string, mixed>, created: bool, password?: string}
     */
    public function create(string $slug, string $name, string $email): array
    {
        try {
            return $this->insert($slug, $name, $email);
        } catch (UniqueConstraintViolationException) {
            // Two creates at once: the unique slug, user or email decided, and the loser is told why.
            return ['error' => Daemon::query()->where('slug', $slug)->exists() ? 'slug_taken' : 'email_taken'];
        }
    }

    /** @return array{error: string}|array{daemon: array<string, mixed>, created: bool, password?: string} */
    private function insert(string $slug, string $name, string $email): array
    {
        return DB::transaction(function () use ($slug, $name, $email) {
            if (Daemon::query()->where('slug', $slug)->exists()) {
                return ['error' => 'slug_taken'];
            }

            if (Daemon::query()->whereHas('user', fn ($query) => $query->where('email', Accounts::normalize($email)))->exists()) {
                return ['error' => 'email_taken'];
            }

            $account = $this->accounts->ensure($email, $name);
            $user = $this->accounts->find($email);
            $this->accounts->enable($user);
            // Read back, so the columns left to their defaults (is_new, token_version) are in the reply too.
            $daemon = Daemon::query()->create(['slug' => $slug, 'user_id' => $user->getKey(), 'name' => $name, 'is_enabled' => true, 'is_advanced' => false])->refresh();

            return ['daemon' => self::shown($daemon->load('user')), ...$account];
        });
    }

    // A create whose apply failed, taken back: the person is removed, and the account goes when the create made it and
    // it is not an admin. The apply may have made their volume, so the row stays, removed, and keeps the slug until
    // `bun deploy.ts purge`, as a removal does: a later person never inherits that volume or a pin to its daemon.
    public function undo(Daemon $daemon, bool $withAccount): void
    {
        DB::transaction(function () use ($daemon, $withAccount) {
            $user = $daemon->user;
            $daemon->update(['user_id' => null, 'is_enabled' => false, 'removed_at' => now(), 'token_version' => $daemon->token_version + 1]);

            if ($withAccount && $user !== null && ! $user->is_admin) {
                $this->accounts->delete($user->email);
            }
        });
    }

    /** @param array{name?: string, enabled?: bool, advanced?: bool} $changes */
    public function update(Daemon $daemon, array $changes): Daemon
    {
        return DB::transaction(function () use ($daemon, $changes) {
            $user = $daemon->user;
            $daemon->update([
                ...(isset($changes['name']) ? ['name' => $changes['name']] : []),
                ...(isset($changes['enabled']) ? ['is_enabled' => $changes['enabled']] : []),
                ...(isset($changes['advanced']) ? ['is_advanced' => $changes['advanced']] : []),
            ]);

            if (isset($changes['name'])) {
                $user->update(['name' => $changes['name']]);
            }

            if (isset($changes['enabled'])) {
                $this->login($user, $changes['enabled']);
            }

            return $daemon->refresh()->load('user');
        });
    }

    // The volume stays, so the row stays too, without its person, until `bun deploy.ts purge`: the slug names the volume
    // and must not go to someone new. Its daemon token ends.
    public function remove(Daemon $daemon): void
    {
        DB::transaction(function () use ($daemon) {
            $user = $daemon->user;
            $daemon->update(['user_id' => null, 'is_enabled' => false, 'removed_at' => now(), 'token_version' => $daemon->token_version + 1]);

            if ($user !== null && ! $user->is_admin) {
                $this->accounts->delete($user->email);
            }
        });
    }

    // Whether this account may log in, as its daemon and admin role say: an admin always may.
    public function login(User $user, bool $isEnabled): void
    {
        if ($isEnabled || $user->is_admin) {
            $this->accounts->enable($user);
        } else {
            $this->accounts->disable($user);
        }
    }

    /** @return array{slug: string, name: ?string, email: ?string, enabled: bool, advanced: bool, removed: bool, new: bool} */
    public static function shown(Daemon $daemon): array
    {
        return [
            'slug' => $daemon->slug,
            'name' => $daemon->name,
            'email' => $daemon->user?->email,
            'enabled' => $daemon->is_enabled,
            'advanced' => $daemon->is_advanced,
            'removed' => $daemon->removed_at !== null,
            'new' => $daemon->is_new,
        ];
    }
}
