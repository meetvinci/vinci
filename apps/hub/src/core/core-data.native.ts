import { env } from '@repo/env/server';
import { Errors } from '@repo/errors/universal';
import { match } from 'ts-pattern';
import type * as CoreTypes from '../types/core.types';

const DATA_PATH = '/hub/data/';
const DATA_FILE = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const DATA_TABLE = '[a-z][a-z0-9_]{0,61}';
const DATA_FIELD = '[a-z][a-z0-9_]{0,62}';
const DATA_ENTRY = '(?!(?:\\.|%2[eE]){1,2}$)(?:[A-Za-z0-9_~.-]|%[0-9A-Fa-f]{2}){1,765}';
const DATA_TIMEOUT_MS = 60_000;
const DATA_TRANSFER_TIMEOUT_MS = 30 * 60_000;
const DATA_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;
const SESSION_COOKIE = 'vinci_session';

const DATA_ROUTES: CoreTypes.CoreDataRoute[] = [
  { kind: 'json', methods: ['GET', 'POST', 'DELETE'], path: /^files$/u },
  { kind: 'json', methods: ['GET'], path: /^files\/summary$/u },
  { kind: 'json', methods: ['POST'], path: /^files\/(?:search|trash|restore|reindex)$/u },
  { kind: 'json', methods: ['PATCH'], path: /^files\/bulk$/u },
  { kind: 'json', methods: ['GET', 'PATCH'], path: new RegExp(`^files/${DATA_FILE}$`, 'u') },
  { kind: 'json', methods: ['GET'], path: new RegExp(`^files/${DATA_FILE}/passages$`, 'u') },
  { kind: 'download', methods: ['GET'], path: new RegExp(`^files/${DATA_FILE}/(?:content|pages/[0-9]{1,6})$`, 'u') },
  { kind: 'download', methods: ['POST'], path: /^files\/download$/u },
  { kind: 'upload', methods: ['PUT'], path: /^files\/upload-content$/u },
  { kind: 'json', methods: ['GET'], path: /^schema$/u },
  { kind: 'json', methods: ['GET', 'POST', 'PATCH'], path: /^tables$/u },
  { kind: 'json', methods: ['GET', 'PATCH', 'DELETE'], path: new RegExp(`^tables/${DATA_TABLE}$`, 'u') },
  { kind: 'json', methods: ['POST', 'PATCH'], path: new RegExp(`^fields/${DATA_TABLE}$`, 'u') },
  { kind: 'json', methods: ['PATCH', 'DELETE'], path: new RegExp(`^fields/${DATA_TABLE}/${DATA_FIELD}$`, 'u') },
  { kind: 'json', methods: ['GET', 'POST'], path: /^relations$/u },
  { kind: 'json', methods: ['GET'], path: new RegExp(`^relations/${DATA_TABLE}$`, 'u') },
  { kind: 'json', methods: ['GET', 'PATCH'], path: new RegExp(`^relations/${DATA_TABLE}/${DATA_FIELD}$`, 'u') },
  { kind: 'json', methods: ['GET', 'POST', 'PATCH', 'DELETE'], path: new RegExp(`^entries/${DATA_TABLE}$`, 'u') },
  { kind: 'json', methods: ['GET', 'PATCH', 'DELETE'], path: new RegExp(`^entries/${DATA_TABLE}/${DATA_ENTRY}$`, 'u') },
];

const DOWNLOAD_REQUEST_HEADERS = ['range', 'if-range', 'if-none-match'];

const DOWNLOAD_RESPONSE_HEADERS = [
  'content-type',
  'content-length',
  'content-encoding',
  'content-disposition',
  'content-range',
  'accept-ranges',
  'etag',
];

export async function coreData(context: CoreTypes.CoreAdminContext): Promise<Response> {
  const { request, url, publicUrl } = context;
  const path = url.pathname.slice(DATA_PATH.length);
  const route = DATA_ROUTES.find((candidate) => candidate.methods.includes(request.method) && candidate.path.test(path));

  if (route === undefined) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  if (request.method !== 'GET' && request.headers.get('origin') !== publicUrl.origin) {
    throw new Errors.FORBIDDEN({ internal: 'A data request without a same-origin Origin' });
  }

  const target = new URL(`/api/${path}`, env.HUB_ACCOUNTS_URL);

  return match(route.kind)
    .with('upload', () => coreDataUpload(context, target))
    .with('json', 'download', (kind) => coreDataRequest(context, target, kind))
    .exhaustive();
}

async function coreDataRequest({ request, url, identity }: CoreTypes.CoreAdminContext, target: URL, kind: 'json' | 'download'): Promise<Response> {
  if (request.method !== 'GET' && !/^application\/json(?:;|$)/iu.test(request.headers.get('content-type') ?? '')) {
    throw new Errors.FORBIDDEN({ internal: 'A data request without JSON' });
  }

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

  return match(kind)
    .with('json', async () => {
      const response = await coreDataFetch(request, target, { headers, timeoutMs: DATA_TIMEOUT_MS });

      return coreDataJson(response);
    })
    .with('download', async () => {
      // SAFETY: the body goes back as the API sent it, undecoded, so Content-Length and Content-Range stay true.
      headers.set('accept-encoding', 'identity');
      coreDataCopy(request.headers, headers, DOWNLOAD_REQUEST_HEADERS);

      const response = await coreDataFetch(request, target, { headers, timeoutMs: DATA_TRANSFER_TIMEOUT_MS });

      return coreDataDownload(response);
    })
    .exhaustive();
}

// SAFETY: the ticket is the upload's only credential, so the session cookie stays here. A declared length is required, so HTTP framing holds the body to it and nothing over the limit reaches the API.
async function coreDataUpload({ request }: CoreTypes.CoreAdminContext, target: URL): Promise<Response> {
  const authorization = request.headers.get('authorization') ?? '';
  const length = request.headers.get('content-length') ?? '';

  if (!/^Bearer \S+$/u.test(authorization) || request.headers.get('content-type') !== 'application/octet-stream') {
    throw new Errors.FORBIDDEN({ internal: 'An upload without a ticket and application/octet-stream' });
  }

  if (!/^[0-9]{1,15}$/u.test(length) || request.headers.has('transfer-encoding')) {
    return new Response(null, { status: 411, headers: { 'Cache-Control': 'no-store' } });
  }

  if (Number(length) > DATA_UPLOAD_MAX_BYTES) {
    return new Response(null, { status: 413, headers: { 'Cache-Control': 'no-store' } });
  }

  const response = await coreDataFetch(request, target, {
    headers: new Headers({
      authorization,
      'accept': 'application/json',
      'content-type': 'application/octet-stream',
      'content-length': length,
    }),
    timeoutMs: DATA_TRANSFER_TIMEOUT_MS,
  });

  return coreDataJson(response);
}

function coreDataFetch(request: Request, target: URL, { headers, timeoutMs }: CoreTypes.CoreDataFetch): Promise<Response> {
  return fetch(target, {
    method: request.method,
    headers,
    body: match(request.method).with('GET', () => null).otherwise(() => request.body),
    redirect: 'error',
    decompress: !headers.has('accept-encoding'),
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]),
  }).catch((error: unknown) => match(request.signal.aborted)
    .with(true, () => new Response(null, { status: 499 }))
    .otherwise(() => {
      throw new Errors.ACCOUNTS_UNAVAILABLE({ internal: `The API did not answer ${request.method} ${target.pathname}`, cause: error });
    }));
}

function coreDataJson(response: Response): Response {
  return new Response(response.body, {
    status: response.status,
    headers: { 'Content-Type': response.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' },
  });
}

// SAFETY: a user's file is served on the app's own origin, so it never runs there or on another site: no sniffing, and a sandbox unless the API sends its own policy.
function coreDataDownload(response: Response): Response {
  const headers = new Headers({
    'cache-control': response.headers.get('cache-control') ?? 'no-store',
    'content-security-policy': response.headers.get('content-security-policy') ?? 'sandbox',
    'cross-origin-resource-policy': 'same-origin',
    'x-content-type-options': 'nosniff',
  });

  coreDataCopy(response.headers, headers, DOWNLOAD_RESPONSE_HEADERS);

  return new Response(response.body, { status: response.status, headers });
}

function coreDataCopy(from: Headers, to: Headers, names: string[]): void {
  for (const name of names) {
    const value = from.get(name);

    if (value !== null) {
      to.set(name, value);
    }
  }
}
