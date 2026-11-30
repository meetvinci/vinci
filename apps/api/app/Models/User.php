<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens;

    protected $fillable = ['email', 'name', 'password', 'disabled_at', 'is_admin'];

    protected $hidden = ['password'];

    protected function casts(): array
    {
        return ['password' => 'hashed', 'disabled_at' => 'datetime', 'is_admin' => 'boolean'];
    }

    // The person's daemon. A removed person's row keeps no user, so this is never a removed one.
    public function daemon(): HasOne
    {
        return $this->hasOne(Daemon::class);
    }
}
