<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// One daemon and everything stored for it. The template daemon has no user.
class Daemon extends Model
{
    use HasFactory;
    use HasUuids;

    public const TEMPLATE = 'template';

    public const SLUG = '/^[a-z0-9][a-z0-9-]{0,62}$/D';

    private const TOKEN_PREFIX = 'daemon';

    private const MCP_TOKEN_PREFIX = 'daemon-mcp';

    protected $fillable = ['slug', 'user_id', 'name', 'is_enabled', 'is_advanced', 'token_version', 'removed_at', 'server_id', 'is_new'];

    protected function casts(): array
    {
        return ['is_enabled' => 'boolean', 'is_advanced' => 'boolean', 'token_version' => 'integer', 'removed_at' => 'datetime', 'is_new' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    // What the daemon sends as its bearer token. Signed with API_INTERNAL_TOKEN, not stored: raising
    // token_version, disabling or removing the daemon ends it.
    public function daemonToken(): string
    {
        return implode('.', [self::TOKEN_PREFIX, $this->id, $this->token_version, self::sign($this->id, $this->token_version)]);
    }

    public static function fromDaemonToken(?string $token): ?self
    {
        return self::fromSigned(self::TOKEN_PREFIX, $token);
    }

    // The data server's own token for this daemon's person: the same secret under another HMAC context, so it
    // opens /internal/mcp only and the daemon store refuses it. Revoked with the daemon token.
    public function mcpToken(): string
    {
        return implode('.', [self::MCP_TOKEN_PREFIX, $this->id, $this->token_version, self::sign($this->id, $this->token_version, self::MCP_TOKEN_PREFIX)]);
    }

    public static function fromMcpToken(?string $token): ?self
    {
        return self::fromSigned(self::MCP_TOKEN_PREFIX, $token);
    }

    private static function fromSigned(string $context, ?string $token): ?self
    {
        [$prefix, $id, $version, $signature] = array_pad(explode('.', (string) $token, 4), 4, '');
        if ($prefix !== $context || ! ctype_digit($version) || ! hash_equals(self::sign($id, (int) $version, $context), $signature)) {
            return null;
        }

        return self::query()->whereKey($id)->where('token_version', (int) $version)->where('is_enabled', true)->whereNull('removed_at')->first();
    }

    private static function sign(string $id, int $version, string $context = self::TOKEN_PREFIX): string
    {
        $secret = (string) config('vinci.internal_token');
        abort_if($secret === '', 503, 'API_INTERNAL_TOKEN is not set.');

        return hash_hmac('sha256', "{$context}:{$id}:{$version}", $secret);
    }
}
