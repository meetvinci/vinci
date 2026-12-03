<!doctype html>
<html lang="{{ $locale }}"><meta charset="utf-8"><title>{{ str_replace('{name}', config('app.name'), $messages['mcp_oauth_connect']) }}</title>
<main>@if ($refused ?? false)
<h1>{{ $messages['mcp_oauth_refused'] }}</h1>
<p>{{ str_replace('{email}', $user->email, $messages['mcp_oauth_signed_in']) }} {{ $messages['mcp_oauth_refused_hint'] }}</p>
@else
<h1>{{ str_replace('{app}', $client->name, $messages['mcp_oauth_consent']) }}</h1>
<p>{{ str_replace('{email}', $user->email, $messages['mcp_oauth_signed_in']) }} {{ $messages['mcp_oauth_access'] }}@if (config('files.disk.secret')) {{ $messages['mcp_oauth_access_files'] }}@endif</p>
<form method="post" action="{{ route('passport.authorizations.approve') }}">@csrf
<input type="hidden" name="auth_token" value="{{ $authToken }}">
<button type="submit">{{ $messages['mcp_oauth_allow'] }}</button></form>
<form method="post" action="{{ route('passport.authorizations.deny') }}">@csrf @method('DELETE')
<input type="hidden" name="auth_token" value="{{ $authToken }}"><button type="submit">{{ $messages['mcp_oauth_deny'] }}</button></form>
@endif
</main></html>
