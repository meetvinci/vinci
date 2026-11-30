import { env } from '@repo/env/server';
import { Errors } from '@repo/errors/universal';
import { match } from 'ts-pattern';
import type * as CoreTypes from '../types/core.types';

const DATA_PATH = /^\/hub\/data\/(?<path>(?:tables|entries|relations|batch)(?:\/[a-z0-9_]+)*)$/u;
const DATA_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const DATA_TIMEOUT_MS = 60_000;
const SESSION_COOKIE = 'vinci_session';

export async function coreData({ request, url, identity, publicUrl }: CoreTypes.CoreAdminContext): Promise<Response> {
  const path = DATA_PATH.exec(url.pathname)?.groups?.path;

  if (path === undefined || !DATA_METHODS.includes(request.method)) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  const isJson = /^application\/json(?:;|$)/iu.test(request.headers.get('content-type') ?? '');

  if (request.method !== 'GET' && (request.headers.get('origin') !== publicUrl.origin || !isJson)) {
    throw new Errors.FORBIDDEN({ internal: 'A data request without a same-origin Origin and JSON' });
  }

  const target = new URL(`/api/${path}`, env.HUB_ACCOUNTS_URL);
  target.search = url.search;

  const headers = new Headers({
    'accept': 'application/json',
    'content-type': 'application/json',
    'cookie': `${SESSION_COOKIE}=${identity.cookie}`,
  });

  // SAFETY: the browser's own CSRF proof goes on as it came and the hub invents none, so Laravel's check decides. The user agent and address are the browser's, as the hub's other calls send them, so the sessions row keeps naming it.
  for (const [name, value] of [
    ['sec-fetch-site', request.headers.get('sec-fetch-site')],
    ['x-xsrf-token', request.headers.get('x-xsrf-token')],
    ['user-agent', identity.client.userAgent],
    ['x-forwarded-for', identity.client.forwardedFor],
  ] as const) {
    if (value !== null) {
      headers.set(name, value);
    }
  }

  const response = await fetch(target, {
    method: request.method,
    headers,
    body: match(request.method).with('GET', () => null).otherwise(() => request.body),
    redirect: 'error',
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(DATA_TIMEOUT_MS)]),
  }).catch((error: unknown) => match(request.signal.aborted)
    .with(true, () => new Response(null, { status: 499 }))
    .otherwise(() => {
      throw new Errors.ACCOUNTS_UNAVAILABLE({ internal: `The API did not answer ${request.method} ${target.pathname}`, cause: error });
    }));

  return new Response(response.body, {
    status: response.status,
    headers: { 'Content-Type': response.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' },
  });
}
