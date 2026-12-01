import { env } from '@repo/env/server';
import { coreServerTarget } from './core-server.native';
import type { Server } from 'bun';

const REPLY_WAIT_SECONDS = 255;
const STORE_PATH = '/internal/daemon';
const UPLOAD_PATH = '/api/files/upload-content';
const STORE_HEADERS = ['authorization', 'accept', 'content-type'];
const MCP_HEADERS = [...STORE_HEADERS, 'mcp-protocol-version', 'mcp-method', 'mcp-name', 'origin'];

export function coreDaemonServer(api: string): Server<undefined> {
  return Bun.serve({
    hostname: env.HUB_HOST,
    port: env.HUB_DAEMON_PORT,
    idleTimeout: REPLY_WAIT_SECONDS,
    routes: {
      [UPLOAD_PATH]: { PUT: (request) => coreDaemonForward(request, new URL(UPLOAD_PATH, api), new Headers({
        'authorization': request.headers.get('authorization') ?? '',
        'content-type': 'application/octet-stream',
        'content-length': request.headers.get('content-length') ?? '0',
      })) },
      [STORE_PATH]: (request) => coreDaemonStore(request, api),
      [`${STORE_PATH}/*`]: (request) => coreDaemonStore(request, api),
      '/internal/mcp': { POST: (request) => coreDaemonForward(request, new URL('/internal/mcp', api), coreDaemonHeaders(request, MCP_HEADERS)) },
    },
    fetch: () => new Response(null, { status: 405 }),
  });
}

// SAFETY: a daemon's own rows, forwarded as they come (method, body, Authorization); the API answers each only for the daemon its token names. The path is set on the API's address, never resolved against it: Bun matches the route before it resolves dot segments, so `/internal/daemon/../..//host/internal/daemon` arrives here as `//host/internal/daemon`, which a relative resolve would read as another host. No other /internal path is forwarded.
function coreDaemonStore(request: Request, api: string): Promise<Response> {
  const target = coreServerTarget(api, new URL(request.url));

  if (target.pathname !== STORE_PATH && !target.pathname.startsWith(`${STORE_PATH}/`)) {
    return Promise.resolve(new Response(null, { status: 404 }));
  }

  return coreDaemonForward(request, target, coreDaemonHeaders(request, STORE_HEADERS));
}

function coreDaemonHeaders(request: Request, names: string[]): Headers {
  const headers = new Headers();

  for (const name of names) {
    const value = request.headers.get(name);

    if (value !== null) {
      headers.set(name, value);
    }
  }

  return headers;
}

// SAFETY: the reply goes back as the API sent it, undecoded, so its Content-Encoding stays true; the API may therefore only use an encoding the daemon asked for.
function coreDaemonForward(request: Request, target: URL, headers: Headers): Promise<Response> {
  headers.set('accept-encoding', request.headers.get('accept-encoding') ?? 'identity');

  return fetch(target, {
    method: request.method,
    headers,
    body: request.body,
    redirect: 'error',
    decompress: false,
  });
}
