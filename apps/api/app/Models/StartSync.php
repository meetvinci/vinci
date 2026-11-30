<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class StartSync extends Model
{
    use HasUuids;

    public const UPDATED_AT = null;

    // Microseconds, so entries made in the same second keep their order.
    protected $dateFormat = 'Y-m-d H:i:s.uP';

    protected $fillable = ['version', 'audit_entry_id'];
}
