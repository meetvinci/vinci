<?php

// Nothing uses Sanctum any more: the login is Laravel's session on the web guard. Without this file the package would
// register /sanctum/csrf-cookie, a route that starts a session.
return [
    'routes' => false,
];
