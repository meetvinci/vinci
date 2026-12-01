<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Ladder\HasRoles;
use Laravel\Passport\Contracts\OAuthenticatable;
use Laravel\Passport\HasApiTokens;

class User extends Authenticatable implements OAuthenticatable
{
    use HasApiTokens;
    use HasFactory;

    // Admin is a role; ask the `admin` Gate (`can('admin')`), never the role rows.
    use HasRoles;

    protected $fillable = ['email', 'name', 'password', 'disabled_at'];

    protected $hidden = ['password'];

    protected function casts(): array
    {
        return ['password' => 'hashed', 'disabled_at' => 'datetime'];
    }

    // The person's daemon. A removed person's row keeps no user, so this is never a removed one.
    public function daemon(): HasOne
    {
        return $this->hasOne(Daemon::class);
    }
}
