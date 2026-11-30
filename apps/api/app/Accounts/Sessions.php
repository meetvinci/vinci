<?php

namespace App\Accounts;

use App\Models\User;
use Illuminate\Support\Facades\DB;

// A login is a Laravel session (the database driver, the encrypted vinci_session cookie). The hub checks it with the
// API on every request (GET /internal/session), so deleting a person's session rows ends their logins at once.
class Sessions
{
    // Every login of this person, but the session in $keep.
    public function endAll(User $user, ?string $keep = null): void
    {
        DB::table(config('session.table'))
            ->where('user_id', $user->getKey())
            ->when($keep !== null, fn ($query) => $query->where('id', '!=', $keep))
            ->delete();
    }
}
