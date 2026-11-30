<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

// Whether one daemon's settings section follows the template, and how the last copy went.
class DaemonSection extends Model
{
    use HasUuids;

    protected $fillable = ['daemon_id', 'section', 'mode', 'sync', 'error'];
}
