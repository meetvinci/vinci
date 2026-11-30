<?php

namespace App\DaemonStore;

// Who the token belongs to, so the daemon checks its token at startup and knows whether it has a person (the
// template daemon has none, so no data server either).
class Daemons extends DaemonStore
{
    public function show()
    {
        $daemon = $this->daemon();

        return ['id' => $daemon->id, 'slug' => $daemon->slug, 'has_user' => $daemon->user_id !== null];
    }
}
