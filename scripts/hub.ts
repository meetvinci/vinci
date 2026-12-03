import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import { homedir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { apiStart, apiStop } from './api';
import type { ApiStack } from './api';
import type { Server, ServerWebSocket, Subprocess } from 'bun';

// `bun run dev:web`: PostgreSQL and the Laravel API (scripts/api.ts), the dev daemon, a local hub and Vite (or with
// --built, the built web app) behind a dev door, which stands in for an install's edge (Caddy): the paths the edge sends
// to the API (the login pages, the data MCP server and its OAuth, the Files library's transfers) go there, everything
// else to the hub, which checks each login with the API as in an install. Two accounts
// with fixed emails: the dev person, who has the daemon `dev` and is an admin, and an admin who is not a person (no
// daemon). The run's printed links log a browser in as either through the API's own login form.
// Development only: the hub image bundles apps/hub alone. The identity comes only from the login cookie, never from
// where a request comes from: every container on the Mac (a bot in the dev sandbox too) reaches this Mac's loopback
// ports through host.docker.internal and arrives as 127.0.0.1.
// Each checkout runs its own stack: its ports from VINCI_DEV_PORT in its .env (scripts/workspace.sh setup gives each
// worktree a block; the main checkout keeps 47190) and its state in its own .local/. --port and --data win.
const DEV = {
  email: 'dev@example.com',
  user: 'dev',
  // VINCI_DEV_NAME names the dev user, set again at every start.
  name: process.env.VINCI_DEV_NAME ?? 'Developer',
  adminEmail: 'admin@example.com',
  adminName: 'Admin',
  port: Number(process.env.VINCI_DEV_PORT ?? 47190),
  // The door, daemon, hub, web app, two sandbox relays, the API and PostgreSQL.
  ports: 8,
  data: '.local',
  loginPath: '/auth/login',
  devLoginPath: '/auth/dev',
  // What an install's edge sends to the API (deploy/caddy/caddy.compose.yaml, @apiPages), and what it never routes.
  apiPaths: [
    /^\/api\/files\/upload-content$/u,
    /^\/api\/files\/[^/]+\/content$/u,
    /^\/auth\//u,
    /^\/mcp$/u,
    /^\/oauth\/(?:authorize|token|register|apps)$/u,
    /^\/oauth\/apps\//u,
    /^\/\.well-known\/oauth-(?:protected-resource|authorization-server)/u,
  ],
  requiredPath: '/auth/required',
  internalPath: /^\/internal(?:\/|$)/u,
  sessionCookie: 'vinci_session',
  // SIGHUP: the terminal running it closed.
  stopSignals: ['SIGINT', 'SIGTERM', 'SIGHUP'],
  stopGraceMs: 3000,
} as const;

// `--sandbox`: bot tools run in the sandbox image, as in an install. A Unix socket does not cross the macOS-Linux VM
// boundary of OrbStack or Docker Desktop, so the container makes its own exec.sock and proxy.sock in /run/sandbox and
// relays them over TCP to loopback bridges here, which connect to the daemon's sockets. Every container on the Mac
// reaches those ports through host.docker.internal, so each connection first sends this run's key: a connection
// without it never reaches the daemon (exec.sock has no other check, and whoever holds it gets the bots' tool calls).
// Development only.
const SANDBOX = {
  image: 'vinci-sandbox:dev',
  sockets: ['exec.sock', 'proxy.sock'],
  keyEnv: 'VINCI_DEV_RELAY_KEY',
  keyWaitMs: 5000,
  // The container's relay: each connection to a socket in /run/sandbox becomes a TCP connection that starts with the key.
  relay: `const net = require('net');
for (const [socket, port] of JSON.parse(process.argv[1])) {
  net.createServer((unix) => {
    const tcp = net.connect(port, 'host.docker.internal');
    const end = () => { unix.destroy(); tcp.destroy(); };
    [unix, tcp].forEach((side) => side.on('error', end).on('close', end));
    tcp.write(process.env.VINCI_DEV_RELAY_KEY + '\\n');
    unix.pipe(tcp).pipe(unix);
  }).listen('/run/sandbox/' + socket);
}`,
  // No firewall confines a dev sandbox, so the image's firewall-wait would wait forever: this stands in for it.
  firewallWait: '#!/bin/sh\n# Development (scripts/hub.ts --sandbox): no firewall confines this sandbox.\nexit 0\n',
} as const;

const root = path.resolve(import.meta.dir, '..');
// What `scripts/workspace.sh archive` removes; scripts/api.ts labels its containers the same way.
const checkoutLabel = `vinci.dev.checkout=${root}`;

interface DevSocket {
  target: string;
  headers: Record<string, string>;
  pending: (string | Uint8Array)[];
  upstream: WebSocket | null;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Each TCP connection from the sandbox that starts with this run's key becomes one connection to the daemon's socket;
// any other is closed before the daemon sees it.
function sandboxBridge(port: number, socketPath: string, key: Buffer) {
  return createServer((tcp) => {
    let head = Buffer.alloc(0);
    const timer = setTimeout(() => tcp.destroy(), SANDBOX.keyWaitMs);

    const sandboxBridgeKey = (chunk: Buffer) => {
      head = Buffer.concat([head, chunk]);
      const newline = head.indexOf(0x0a);

      if (newline < 0) {
        if (head.length > key.length) {
          tcp.destroy();
        }

        return;
      }

      clearTimeout(timer);
      tcp.off('data', sandboxBridgeKey);
      const given = head.subarray(0, newline);

      if (given.length !== key.length || !timingSafeEqual(given, key)) {
        tcp.destroy();
        return;
      }

      const unix = connect(socketPath);

      const end = () => {
        tcp.destroy();
        unix.destroy();
      };

      unix.on('error', end).on('close', end);
      tcp.on('close', end);
      unix.write(head.subarray(newline + 1));
      tcp.pipe(unix).pipe(tcp);
    };

    tcp.on('error', () => tcp.destroy()).on('close', () => clearTimeout(timer));
    tcp.on('data', sandboxBridgeKey);
  }).listen(port, '127.0.0.1');
}

// The dev accounts, made once and kept with their passwords in the data folder: a new password would end every login.
async function devAccounts(stack: ApiStack, file: string): Promise<Record<string, string>> {
  const saved = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) as Record<string, string> : {};
  const accounts = [[DEV.email, DEV.name], [DEV.adminEmail, DEV.adminName]] as const;

  const passwords = Object.fromEntries(await Promise.all(accounts.map(async ([email, name]) => {
    const created = (await stack.artisan(['vinci:user', email, `--name=${name}`, '--new', '--quiet'])).trim();

    return [email, created || saved[email] || (await stack.artisan(['vinci:user', email, '--quiet'])).trim()];
  })));

  await writeFile(file, JSON.stringify(passwords), { mode: 0o600 });
  await stack.artisan(['vinci:daemon', DEV.user, DEV.email, '--admin']);
  await stack.artisan(['vinci:admin', DEV.adminEmail]);

  return passwords;
}

// The printed link's login: the API's form, filled in with the account's password as a browser would.
async function devLogin(api: string, email: string, password: string): Promise<Response> {
  const form = await fetch(`${api}${DEV.loginPath}`);
  const token = /name="_token" value="([^"]+)"/u.exec(await form.text())?.[1] ?? '';
  const cookie = form.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ');

  const login = await fetch(`${api}${DEV.loginPath}`, {
    method: 'POST',
    redirect: 'manual',
    headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      _token: token,
      email,
      password,
      redirect_url: '/',
    }),
  });

  // A refused login answers the form again (401); a login redirects. Both set a vinci_session cookie.
  return login.status === 302
    ? login
    : new Response(`The API refused the dev login of ${email} (${login.status}).\n`, { status: 500 });
}

// A browser shares cookies across the ports of one host, so each door keeps the login under its own name (the
// session cookie's name plus the door's port): a login to another checkout's stack never replaces this one. The hub and
// the API see the name they know.
function devCookieName(door: number): string {
  return `${DEV.sessionCookie}_${door}`;
}

// The browser's Cookie header as the hub and the API read it: this door's login under the session cookie's own name,
// and none of another door's.
function devCookieHeader(headers: Headers, door: number): void {
  const own = `${devCookieName(door)}=`;

  const pairs = (headers.get('cookie') ?? '').split(';').map((pair) => pair.trim())
    .filter((pair) => pair && !pair.startsWith(`${DEV.sessionCookie}=`))
    .map((pair) => (pair.startsWith(own) ? `${DEV.sessionCookie}=${pair.slice(own.length)}` : pair));

  if (pairs.length > 0) {
    headers.set('cookie', pairs.join('; '));
  } else {
    headers.delete('cookie');
  }
}

// The API's cookies as this door hands them to a browser: the login under the door's name, and over plain HTTP
// (--url http://<address>, localhost) without the Secure flag, which a browser would drop.
function devCookies(response: Response, secure: boolean, door: number): Response {
  const headers = new Headers(response.headers);

  headers.delete('set-cookie');
  response.headers.getSetCookie().forEach((line) => {
    const named = line.startsWith(`${DEV.sessionCookie}=`) ? `${devCookieName(door)}${line.slice(DEV.sessionCookie.length)}` : line;

    headers.append('set-cookie', secure ? named : named.replace(/;\s*secure(?=;|$)/giu, ''));
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function dev() {
  // From the start: a signal during startup stops what started so far (the API's containers) once that step ends.
  // `bun run dev:web` runs this script directly, not through turbo, whose launcher drops a SIGINT sent from outside.
  let signalled = '';

  const stopSignal = new Promise<string>((done) => {
    DEV.stopSignals.forEach((signal) => process.once(signal, () => {
      signalled = signal;
      done(signal);
    }));
  });

  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: {
      url: { type: 'string' },
      port: { type: 'string', default: String(DEV.port) },
      data: { type: 'string', default: path.join(root, DEV.data) },
      sandbox: { type: 'boolean', default: false },
      built: { type: 'boolean', default: false },
      files: { type: 'boolean', default: false },
    },
  });

  const base = Number(values.port);

  if (!Number.isInteger(base) || base < 1 || base > 65536 - DEV.ports) {
    fail(`--port takes the first of ${DEV.ports} free ports: ${values.port}`);
  }

  const image = values.sandbox ? Bun.spawnSync(['docker', 'image', 'inspect', SANDBOX.image], { stdout: 'ignore', stderr: 'pipe' }) : null;

  if (image && !image.success) {
    const platform = process.arch === 'arm64' ? 'linux/arm64' : 'linux/amd64';

    fail(image.stderr.toString().includes('No such image')
      ? `--sandbox needs the ${SANDBOX.image} image: bun scripts/deploy.ts images sandbox --platform ${platform} --tag dev`
      : `--sandbox needs Docker (OrbStack or Docker Desktop) running: ${image.stderr.toString().trim()}`);
  }

  // What turbo's dev task depended on; cached, so a run with unchanged messages takes under a second.
  const messages = Bun.spawnSync(['bun', 'x', 'turbo', 'run', 'i18n:compile', '--filter=@repo/i18n', '--output-logs=errors-only'], {
    cwd: root,
    stdout: 'inherit',
    stderr: 'inherit',
  });

  if (!messages.success) {
    fail('The i18n messages did not compile: see the turbo output above');
  }

  const build = values.built ? Bun.spawnSync(['bun', 'x', 'vite', 'build'], {
    cwd: path.join(root, 'apps/web'),
    stdout: 'inherit',
    stderr: 'inherit',
  }) : null;

  if (build && !build.success) {
    fail('--built could not build the web app: see the vite output above');
  }

  // Nothing has started yet.
  if (signalled) {
    process.exit(0);
  }

  const ports = { door: base, daemon: base + 1, hub: base + 2, web: base + 3, sandbox: [base + 4, base + 5], api: base + 6 };
  const hub = `http://127.0.0.1:${ports.hub}`;
  const publicUrl = values.url ? URL.parse(values.url)?.origin ?? fail(`--url is not an address: ${values.url}`) : `http://localhost:${ports.door}`;
  // A phone or another computer reaches the door only with --url. Every browser logs in once through the printed link.
  const host = values.url ? '0.0.0.0' : '127.0.0.1';
  const requested = path.resolve(values.data.replace(/^~(?=\/|$)/u, homedir()));

  await mkdir(requested, { recursive: true, mode: 0o700 });

  // The hub refuses an owner socket below a symlinked folder (/tmp on macOS is one), so every path uses the real one.
  const data = await realpath(requested);
  // VINCI_DEV_LOGIN_SECRET keeps the login link the same across restarts, for a stack shown to others behind --url.
  // An empty value counts as unset: an empty secret would let any link log in.
  const fixedSecret = process.env.VINCI_DEV_LOGIN_SECRET;
  const secret = fixedSecret !== undefined && fixedSecret !== '' ? fixedSecret : crypto.randomUUID();
  const sandboxDir = values.sandbox ? path.join(data, 'sandbox') : undefined;

  // The door's port first: starting the API replaces this worktree's API on the same port, which a run that already
  // listens here still uses.
  await new Promise<void>((done) => {
    const probe = createServer()
      .once('error', () => fail(`Port ${ports.door} is taken: is bun run dev:web already running? Stop it, or pass --port.`))
      .listen(ports.door, host, () => probe.close(() => done()));
  });

  const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

  const stack = await apiStart({
    port: ports.api,
    data: path.join(data, 'api'),
    publicUrl,
    files: values.files,
  }).catch((error: unknown) => fail(`The API did not start: ${reason(error)}`));

  const passwordsFile = path.join(data, 'api/dev-passwords.json');

  // The API's containers outlive this process: when the setup fails, they stop before it exits.
  const setup = async () => {
    const accounts = await devAccounts(stack, passwordsFile);
    const { daemons } = JSON.parse(await stack.artisan(['vinci:daemons'])) as { daemons: { slug: string; daemon_token: string | null }[] };
    const token = daemons.find((daemon) => daemon.slug === DEV.user)?.daemon_token;

    if (!token) {
      throw new Error(`The API has no enabled daemon ${DEV.user}.`);
    }

    // The admin panel's version line: what an image would show, marked as a dev run.
    const { version: release } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')) as { version: string };

    return { passwords: accounts, daemonToken: token, version: release };
  };

  const { passwords, daemonToken, version } = await setup().catch(async (error: unknown) => {
    await apiStop(ports.api);

    return fail(`The dev accounts could not be set up: ${reason(error)}`);
  });

  if (signalled) {
    await apiStop(ports.api);
    console.log(`\nDev hub stopped while starting: ${signalled}`);
    process.exit(0);
  }

  const origin = new URL(publicUrl);
  const secure = origin.protocol === 'https:';

  async function forward(request: Request, server: Server<DevSocket>): Promise<Response | undefined> {
    const url = new URL(request.url);
    const target = new URL(`${url.pathname}${url.search}`, hub);
    const headers = new Headers(request.headers);

    headers.delete('host');
    devCookieHeader(headers, ports.door);

    // The hub checks the login with the API's /internal/session; without a cookie there is nothing to check. Having one
    // proves nothing (the login page gives every visitor one): the hub decides.
    if (!headers.get('cookie')?.includes(`${DEV.sessionCookie}=`)) {
      return new Response('Not logged in: open the login link that `bun run dev:web` printed, once in this browser.\n', { status: 401 });
    }

    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      target.protocol = 'ws:';

      const relayed = ['origin', 'cookie'].flatMap((name) => {
        const value = headers.get(name);

        return value ? [[name, value]] : [];
      });

      const socket: DevSocket = {
        target: target.href,
        headers: Object.fromEntries(relayed),
        pending: [],
        upstream: null,
      };

      return server.upgrade(request, { data: socket }) ? undefined : new Response(null, { status: 426 });
    }

    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.body,
      redirect: 'manual',
      decompress: false,
    });

    // As the edge does: a page load whose cookie the hub refuses goes back to the login page.
    if (response.status === 401 && request.headers.get('sec-fetch-mode') === 'navigate') {
      return api(new Request(new URL(DEV.requiredPath, request.url), { headers: { 'x-vinci-original-uri': `${url.pathname}${url.search}` } }));
    }

    return response;
  }

  async function login(url: URL): Promise<Response> {
    const given = Buffer.from(url.searchParams.get('secret') ?? '');

    if (given.length !== secret.length || !timingSafeEqual(given, Buffer.from(secret))) {
      return new Response(null, { status: 403 });
    }

    const email = url.searchParams.get('as') === 'admin' ? DEV.adminEmail : DEV.email;

    return devCookies(await devLogin(stack.url, email, passwords[email] ?? ''), secure, ports.door);
  }

  // As the edge does: the API's pages, with the visitor's host and scheme, which the API trusts from a proxy and names in
  // its links, its redirects and the OAuth discovery documents.
  async function api(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const headers = new Headers(request.headers);

    headers.delete('host');
    devCookieHeader(headers, ports.door);
    headers.set('x-forwarded-host', origin.host);
    headers.set('x-forwarded-proto', origin.protocol.slice(0, -1));

    return devCookies(await fetch(new URL(`${url.pathname}${url.search}`, stack.url), {
      method: request.method,
      headers,
      body: request.body,
      redirect: 'manual',
    }), secure, ports.door);
  }

  const server = Bun.serve<DevSocket>({
    hostname: host,
    port: ports.door,
    idleTimeout: 255,
    fetch: (request, bun) => {
      const url = new URL(request.url);

      if (DEV.internalPath.test(url.pathname)) {
        return new Response(null, { status: 404 });
      }

      if (url.pathname === DEV.devLoginPath) {
        return login(url);
      }

      if (DEV.apiPaths.some((apiPath) => apiPath.test(url.pathname))) {
        return api(request);
      }

      return forward(request, bun);
    },
    websocket: {
      open(socket: ServerWebSocket<DevSocket>) {
        const upstream: WebSocket = Reflect.construct(WebSocket, [socket.data.target, { headers: socket.data.headers }]);

        upstream.binaryType = 'arraybuffer';
        upstream.addEventListener('open', () => socket.data.pending.splice(0).forEach((message) => upstream.send(message)));
        upstream.addEventListener('message', (event) => socket.send(event.data as string | ArrayBuffer));
        upstream.addEventListener('close', () => socket.close());
        socket.data.upstream = upstream;
      },
      message(socket, message) {
        const payload = typeof message === 'string' ? message : Uint8Array.from(message);

        if (socket.data.upstream?.readyState === WebSocket.OPEN) {
          socket.data.upstream.send(payload);
        } else {
          socket.data.pending.push(payload);
        }
      },
      close(socket) {
        socket.data.upstream?.close();
      },
    },
  });

  const children: [string, Subprocess][] = [
    ['daemon', Bun.spawn(['bun', '--watch', 'src/entry.native.ts'], {
      cwd: path.join(root, 'apps/daemon'),
      env: {
        ...process.env,
        DATA_DIR: data,
        MOBILE_SCHEME: 'vinci-dev',
        DAEMON_HOST: host,
        DAEMON_PORT: String(ports.daemon),
        DAEMON_SANDBOX_DIR: sandboxDir,
        DAEMON_ALLOWED_ORIGINS: publicUrl,
        WEB_PUBLIC_URL: publicUrl,
        VINCI_API_URL: stack.url,
        VINCI_API_TOKEN: daemonToken,
      },
      stdout: 'inherit',
      stderr: 'inherit',
    })],
    ['hub', Bun.spawn(['bun', '--watch', 'src/entry.native.ts'], {
      cwd: path.join(root, 'apps/hub'),
      env: {
        ...process.env,
        HUB_HOST: '127.0.0.1',
        HUB_PORT: String(ports.hub),
        // The dev daemon calls the API itself, and its own port is 47191: the hub's daemon listener takes any free port.
        HUB_DAEMON_PORT: '0',
        HUB_WEB_URL: `http://127.0.0.1:${ports.web}`,
        HUB_PUBLIC_URL: publicUrl,
        // The API lists the dev person and the template; only the dev person has a daemon here.
        HUB_DAEMONS: JSON.stringify({ [DEV.user]: { daemonUrl: `http://127.0.0.1:${ports.daemon}`, socketPath: path.join(data, 'data/ipc/rpc.sock') } }),
        HUB_ACCOUNTS_URL: stack.url,
        HUB_ACCOUNTS_TOKEN: stack.internalToken,
        VINCI_VERSION: `${version} (dev)`,
      },
      stdout: 'inherit',
      stderr: 'inherit',
    })],
    // --built serves the production build the way an install's web container does: no hot reload.
    ['web', Bun.spawn(values.built ? ['bun', 'src/application/server.bun.ts'] : ['bun', 'x', 'vite', 'dev', '--host', host, '--port', String(ports.web), '--strictPort'], {
      cwd: path.join(root, 'apps/web'),
      env: {
        ...process.env,
        DAEMON_PORT: String(ports.daemon),
        WEB_PORT: String(ports.web),
        WEB_HUB_URL: hub,
      },
      stdout: 'inherit',
      stderr: 'inherit',
    })],
  ];

  const sandboxName = `vinci-dev-sandbox-${ports.door}`;
  const relayKey = randomBytes(32).toString('hex');
  const relayPorts = SANDBOX.sockets.map((socket, index) => [socket, ports.sandbox[index]] as const);
  const bridges = sandboxDir ? relayPorts.map(([socket, port]) => sandboxBridge(port, path.join(sandboxDir, socket), Buffer.from(relayKey))) : [];

  if (sandboxDir) {
    const skills = path.join(homedir(), '.agents');
    const firewallWait = path.join(data, 'dev-firewall-wait');
    const folders = [path.join(data, 'agents'), path.join(data, 'bot-home'), sandboxDir];

    await Promise.all(folders.map((folder) => mkdir(folder, { recursive: true, mode: 0o700 })));
    await writeFile(firewallWait, SANDBOX.firewallWait, { mode: 0o755 });
    // A run killed before it could stop its container leaves it behind under this run's name.
    Bun.spawnSync(['docker', 'rm', '--force', sandboxName], { stdout: 'ignore', stderr: 'ignore' });

    // Like deploy/compose/sandbox.yaml, without the firewall and the disk: the bot folders and the daemon's folder at
    // the daemon's own paths (pi-env and the secrets proxy's files use them), the bots' home, shared skills read only.
    // Only the relay gets the key in its environment. A bot could still read it from /proc (same uid), which gives it
    // nothing: it reaches /run/sandbox/exec.sock directly, as in an install.
    children.push(['sandbox', Bun.spawn([
      'docker', 'run', '--rm', '--label', checkoutLabel, '--name', sandboxName, '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true',
      '--memory', '512m', '--memory-swap', '512m', '--cpus', '1', '--pids-limit', '256',
      '--tmpfs', '/tmp:rw,nosuid,nodev,size=256m', '--tmpfs', '/run/sandbox:uid=1000,gid=1000,mode=0700',
      '--volume', `${folders[0]}:${folders[0]}`, '--volume', `${folders[1]}:/home/bot`, '--volume', `${sandboxDir}:${sandboxDir}:ro`,
      '--volume', `${firewallWait}:/usr/local/bin/firewall-wait:ro`, ...(existsSync(skills) ? ['--volume', `${skills}:${skills}:ro`] : []),
      '--env', SANDBOX.keyEnv, '--entrypoint', '/usr/bin/tini', SANDBOX.image, '--', '/bin/sh', '-c',
      `node -e "$1" "$2" & unset ${SANDBOX.keyEnv}; exec /usr/local/bin/sandbox`, 'relay', SANDBOX.relay, JSON.stringify(relayPorts),
    ], {
      env: { ...process.env, [SANDBOX.keyEnv]: relayKey },
      stdout: 'inherit',
      stderr: 'inherit',
    })]);
  }

  console.log(`\nDev hub: ${publicUrl}${values.built ? ', serving the built web app (no hot reload)' : ''}. Log in once in each browser with`
    + ` ${publicUrl}${DEV.devLoginPath}?secret=${secret} (${secret === fixedSecret ? 'fixed by VINCI_DEV_LOGIN_SECRET' : "this run's link"}; the login lasts 7 days, across restarts). You are ${DEV.email},`
    + ` an admin of this hub; /admin is the admin panel. ${publicUrl}${DEV.devLoginPath}?secret=${secret}&as=admin logs this browser in as`
    + ` ${DEV.adminEmail} instead, an admin with no workspace${values.built ? '' : ', whose panel loads only with --built'}.`
    + ` Both accounts' passwords, for ${publicUrl}${DEV.loginPath}: ${passwordsFile}. The API: ${stack.url}, PostgreSQL: 127.0.0.1:${ports.api + 1}`
    + ` (bun scripts/api.ts artisan --port ${ports.api} -- <command>).\n`);

  const exited = await Promise.race([
    stopSignal,
    ...children.map(([name, child]) => child.exited.then((code) => `${name} exited with ${code}`)),
  ]);

  console.log(`\nDev hub stopping: ${exited}`);
  children.forEach(([, child]) => child.kill());
  // `bun --watch` keeps a process whose script has returned (the hub's does on a signal) waiting for file changes.
  await Promise.all(children.map(([, child]) => Promise.race([child.exited, Bun.sleep(DEV.stopGraceMs)]).then(() => child.kill('SIGKILL'))));
  await Promise.all(children.map(([, child]) => child.exited));
  bridges.forEach((bridge) => bridge.close());

  if (sandboxDir) {
    Bun.spawnSync(['docker', 'rm', '--force', sandboxName], { stdout: 'ignore', stderr: 'ignore' });
  }
  await apiStop(ports.api);
  await server.stop(true);
}

const commands = { dev };
const command = process.argv[2] ?? '';

if (!(command in commands)) {
  fail('Usage: bun scripts/hub.ts dev [--url <origin>] [--port <first port>] [--data <directory>] [--sandbox] [--built] [--files]\n'
    + `  --port   first of ${DEV.ports} ports (default ${DEV.port}, from VINCI_DEV_PORT); --data  state folder (default .local)\n`
    + '  --built  build the web app and serve that build, as an install does, instead of Vite (no hot reload)\n'
    + '  --files  also start the object store, Qdrant, the indexer and the queue worker of the Files library');
}

await commands[command as keyof typeof commands]();
