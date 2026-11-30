<?php

namespace App\Http\Middleware;

use Illuminate\Contracts\Session\Session;
use Illuminate\Session\Middleware\StartSession;
use Symfony\Component\HttpFoundation\Response;

// Laravel's StartSession, but it never saves the session or sends its cookie: the hub's login check only reads who a
// vinci_session cookie belongs to. The one place the API leaves Laravel's default, because StartSession saves every
// session it starts: each check would renew the login's row (a copied cookie in use would never end on the server),
// insert a guest row for every made-up cookie, and could write an old payload over one the OAuth consent just saved.
// It still reads the row as Laravel does (a row idle past the lifetime is no login), the web guard still decides who
// the person is, and Laravel still prunes expired rows on its lottery.
class ReadSession extends StartSession
{
    protected function addCookieToResponse(Response $response, Session $session) {}

    protected function saveSession($request) {}
}
