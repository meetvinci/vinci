<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use Ladder\Ladder;

// The roles an account can hold (rows in `user_role`), and the two Gates that answer an account's two separate
// questions: `admin`, may it administer (it holds the admin role), and `user`, does it belong to the team (it has an
// active personal space: a daemon that is enabled and not removed). An admin may be either, or only administer.
class LadderServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Ladder::role('admin', 'Admin', ['administer'])
            ->description('Opens the admin panel: the people, the admins, global settings and suggested bots.');
        Gate::define('admin', fn (User $user) => $user->hasPermission('administer'));
        Gate::define('user', fn (User $user) => $user->daemon()->where('is_enabled', true)->whereNull('removed_at')->exists());
    }
}
