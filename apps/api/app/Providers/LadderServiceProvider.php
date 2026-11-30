<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use Ladder\Ladder;

// The roles an account can hold (rows in `user_role`), and the one Gate that answers "may this account administer".
// Whether an account belongs to the team is a separate question: it has an active daemon.
class LadderServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Ladder::role('admin', 'Admin', ['administer'])
            ->description('Opens the admin panel: the people, the admins, global settings and suggested bots.');
        Gate::define('admin', fn (User $user) => $user->hasPermission('administer'));
    }
}
