<?php

namespace App\DaemonStore;

// Who the token belongs to, so the daemon checks its token at startup, and the data server's own token for the
// daemon's person (none for the template daemon, so no data server either).
class Daemons extends DaemonStore
{
    public function show()
    {
        $daemon = $this->daemon();

        return [
            'id' => $daemon->id,
            'slug' => $daemon->slug,
            'has_user' => $daemon->user_id !== null,
            'mcp_token' => $daemon->user_id === null ? null : $daemon->mcpToken(),
        ];
    }
}
