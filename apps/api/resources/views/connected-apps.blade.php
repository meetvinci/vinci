<!doctype html>
<html lang="{{ $locale }}"><meta charset="utf-8"><title>{{ $messages['mcp_oauth_apps'] }} · {{ config('app.name') }}</title>
<main><h1>{{ $messages['mcp_oauth_apps'] }}</h1>
@forelse ($clients as $client)
<form method="post" action="/oauth/apps/{{ $client->id }}">@csrf @method('DELETE')
<p>{{ $client->name }} <button type="submit">{{ $messages['mcp_oauth_disconnect'] }}</button></p></form>
@empty
<p>{{ $messages['mcp_oauth_empty'] }}</p>
@endforelse
</main></html>
