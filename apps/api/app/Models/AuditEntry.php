<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

// One admin read or change. Never updated or deleted.
class AuditEntry extends Model
{
    use HasUuids;

    public const UPDATED_AT = null;

    // Microseconds, so entries made in the same second keep their order.
    protected $dateFormat = 'Y-m-d H:i:s.uP';

    protected $fillable = ['admin', 'kind', 'action', 'detail', 'user_slug', 'bot_id', 'conversation_id', 'status'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime', 'conversation_id' => 'integer', 'status' => 'integer'];
    }
}
