import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

// Development and tests only: PostgreSQL and the Laravel API (apps/api) of one worktree in Docker, on two ports (the
// API's and the next, PostgreSQL's) and one data folder, so two worktrees or two runs never share either. The API runs
// from the source, bind mounted into the image of deploy/docker/Dockerfile's api target (PHP and its extensions), with
// PHP's own server: an edit to apps/api applies on the next request, a new composer.lock on the next start, and only a
// change to the Dockerfile's api target needs `build`. Composer runs in its own container, so the host needs no PHP.
// Migrations run at every start. Every container and network carries the checkout's label, which
// `scripts/workspace.sh archive` removes. Plain Node APIs, so a Vitest global setup can import apiStart and apiStop too.
const API = {
  image: 'vinci-api:dev',
  postgresImage: 'postgres:18-alpine',
  composerImage: 'composer:2',
  // The seventh port of this checkout's dev block (scripts/hub.ts), and its data folder.
  port: Number(process.env.VINCI_DEV_PORT ?? 47190) + 6,
  database: 'vinci',
  readyMs: 180_000,
  pollMs: 250,
  logLines: 40,
} as const;

const root = path.resolve(import.meta.dirname, '..');
const source = path.join(root, 'apps/api');
const label = ['--label', `vinci.dev.checkout=${root}`];
const dataDefault = path.join(root, '.local/api');

interface ApiSecrets {
  appKey: string;
  internalToken: string;
  databasePassword: string;
}

interface ApiRun {
  code: number;
  stdout: string;
  stderr: string;
}

export interface ApiStack {
  // The API's address on this machine's loopback.
  url: string;
  // API_INTERNAL_TOKEN: the bearer secret of /internal/*.
  internalToken: string;
  // `php artisan <args>` in the running API; resolves with its stdout.
  artisan: (args: string[]) => Promise<string>;
  // One SQL statement in the database, as its owner.
  sql: (statement: string) => Promise<string>;
}

function apiRun(command: string, args: string[], env: Record<string, string> = {}): Promise<ApiRun> {
  return new Promise((done, failed) => {
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', failed);
    child.on('close', (code) => done({
      code: code ?? 1,
      stdout,
      stderr,
    }));
  });
}

async function apiDocker(args: string[], env: Record<string, string> = {}): Promise<string> {
  const result = await apiRun('docker', args, env);

  if (result.code !== 0) {
    throw new Error(`docker ${args.slice(0, 2).join(' ')} failed: ${result.stderr.trim() || result.stdout.trim()}`);
  }

  return result.stdout;
}

// Named after the worktree's folder and the API's port: what a stop removes, and a start replaces.
function apiNames(port: number) {
  const prefix = `${path.basename(root)}-api-${port}`;

  return { network: `${prefix}-network`, api: prefix, postgres: `${path.basename(root)}-postgres-${port}` };
}

// Kept in the data folder, so the API's encryption key and its logins outlive a restart.
async function apiSecrets(data: string): Promise<ApiSecrets> {
  const file = path.join(data, 'secrets.json');

  if (existsSync(file)) {
    return JSON.parse(await readFile(file, 'utf8')) as ApiSecrets;
  }

  const secrets: ApiSecrets = {
    appKey: `base64:${randomBytes(32).toString('base64')}`,
    internalToken: randomBytes(32).toString('hex'),
    databasePassword: randomBytes(24).toString('hex'),
  };

  await writeFile(file, JSON.stringify(secrets), { mode: 0o600 });

  return secrets;
}

async function apiImage(build: boolean): Promise<void> {
  if (!build && (await apiRun('docker', ['image', 'inspect', API.image])).code === 0) {
    return;
  }

  const platform = process.arch === 'arm64' ? 'linux/arm64' : 'linux/amd64';

  const result = await new Promise<number>((done) => {
    spawn('bun', [path.join(root, 'scripts/deploy.ts'), 'images', 'api', '--platform', platform, '--tag', 'dev'], { stdio: 'inherit' })
      .on('close', (code) => done(code ?? 1));
  });

  if (result !== 0) {
    throw new Error(`Building ${API.image} failed: see the output above.`);
  }
}

// Composer's install into apps/api/vendor, when there is none or composer.lock changed since.
async function apiVendor(user: string): Promise<void> {
  const installed = path.join(source, 'vendor/composer/installed.json');

  if (existsSync(installed) && statSync(installed).mtimeMs >= statSync(path.join(source, 'composer.lock')).mtimeMs) {
    return;
  }

  await apiDocker(['run', '--rm', ...label, '--user', user, '--env', 'COMPOSER_HOME=/tmp/composer', '--volume', `${source}:/app`, '--workdir', '/app',
    API.composerImage, 'install', '--no-interaction', '--prefer-dist', '--no-progress']);
}

// Polls ready until it holds, the container stops, or the deadline passes; then fails with the container's last logs.
async function apiWait(what: string, container: string, ready: () => Promise<boolean>, deadline = Date.now() + API.readyMs): Promise<void> {
  if (await ready()) {
    return;
  }

  const state = await apiRun('docker', ['container', 'inspect', '--format', '{{.State.Running}}', container]);

  if (state.stdout.trim() === 'true' && Date.now() < deadline) {
    await new Promise((done) => {
      setTimeout(done, API.pollMs);
    });

    return apiWait(what, container, ready, deadline);
  }

  const logs = await apiRun('docker', ['logs', '--tail', String(API.logLines), container]);

  throw new Error(`${what} did not start:\n${logs.stdout}${logs.stderr}`);
}

// Stops what apiStart started for this port. The data folder stays.
export async function apiStop(port: number): Promise<void> {
  const names = apiNames(port);

  await apiRun('docker', ['rm', '--force', '--volumes', names.api, names.postgres]);
  await apiRun('docker', ['network', 'rm', names.network]);
}

// Starts PostgreSQL on port + 1 and the API on port, both on 127.0.0.1 only, with their state in data; replaces a
// stack this worktree left on the same port. Resolves once migrations ran and the API answers.
export async function apiStart({ port, data, build = false }: { port: number; data: string; build?: boolean }): Promise<ApiStack> {
  const names = apiNames(port);
  const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
  const folders = { postgres: path.join(data, 'postgres'), storage: path.join(data, 'storage') };

  await Promise.all(Object.values(folders).map((folder) => mkdir(folder, { recursive: true, mode: 0o700 })));

  const secrets = await apiSecrets(data);
  const url = `http://127.0.0.1:${port}`;

  // Passed by name only, so no secret shows in a process list.
  const env = {
    POSTGRES_PASSWORD: secrets.databasePassword,
    DB_PASSWORD: secrets.databasePassword,
    APP_KEY: secrets.appKey,
    API_INTERNAL_TOKEN: secrets.internalToken,
  };

  await apiStop(port);
  await Promise.all([
    apiImage(build),
    apiVendor(user),
  ]);
  await apiDocker(['network', 'create', ...label, names.network]);

  try {
    // As its own uid, so the files in the data folder stay the developer's.
    await apiDocker(['run', '--detach', ...label, '--name', names.postgres, '--network', names.network, '--user', user, '--publish', `127.0.0.1:${port + 1}:5432`,
      '--volume', `${folders.postgres}:/var/lib/postgresql`, '--env', 'POSTGRES_PASSWORD', '--env', `POSTGRES_DB=${API.database}`, API.postgresImage], env);
    // Over TCP: the first start's initialization server listens on its socket only.
    await apiWait('PostgreSQL', names.postgres, async () => (await apiRun('docker', ['exec', names.postgres, 'pg_isready', '--host', '127.0.0.1', '--username', 'postgres', '--dbname', API.database])).code === 0);

    // The source at /src/apps/api beside the i18n messages, as in the repo, where the API finds them. Laravel's
    // storage and its bootstrap caches stay out of the source folder: storage in the data folder, caches in /tmp.
    const caches = ['PACKAGES', 'SERVICES', 'CONFIG', 'ROUTES', 'EVENTS'].flatMap((name) => ['--env', `APP_${name}_CACHE=/tmp/vinci-cache/${name.toLowerCase()}.php`]);

    // The image's php.ini fills neither $_ENV nor, under PHP's own server, $_SERVER from the environment, so its workers
    // would miss LARAVEL_STORAGE_PATH and look for the Passport keys in the source folder: an ini of /tmp turns $_ENV on.
    const start = [
      'mkdir -p /storage/oauth /storage/logs /storage/app /storage/framework/cache /storage/framework/sessions /storage/framework/views /tmp/vinci-cache /tmp/vinci-views /tmp/vinci-php',
      'echo variables_order=EGPCS > /tmp/vinci-php/env.ini',
      '(test -s /storage/oauth/oauth-private.key && test -s /storage/oauth/oauth-public.key || php artisan passport:keys --force)',
      'php artisan migrate --force --no-interaction',
      'exec php artisan serve --host=0.0.0.0 --port=8080 --no-reload',
    ].join(' && ');

    await apiDocker(['run', '--detach', ...label, '--name', names.api, '--network', names.network, '--user', user, '--publish', `127.0.0.1:${port}:8080`,
      '--volume', `${source}:/src/apps/api`, '--volume', `${path.join(root, 'packages/i18n/messages')}:/src/packages/i18n/messages:ro`,
      '--volume', `${folders.storage}:/storage`, '--workdir', '/src/apps/api',
      '--env', 'APP_KEY', '--env', 'API_INTERNAL_TOKEN', '--env', 'DB_PASSWORD', '--env', 'APP_ENV=local', '--env', 'LOG_CHANNEL=stderr',
      '--env', 'DB_CONNECTION=pgsql', '--env', `DB_HOST=${names.postgres}`, '--env', `DB_DATABASE=${API.database}`, '--env', 'DB_USERNAME=postgres',
      // The login's session as in the image, every variable named, since an older dev image carries other values; over
      // plain HTTP the dev door drops the cookie's Secure flag.
      '--env', 'CACHE_STORE=database', '--env', 'SESSION_DRIVER=database', '--env', 'SESSION_COOKIE=vinci_session', '--env', 'SESSION_LIFETIME=10080',
      '--env', 'SESSION_PATH=/', '--env', 'SESSION_SECURE_COOKIE=true', '--env', 'LARAVEL_STORAGE_PATH=/storage', '--env', 'VIEW_COMPILED_PATH=/tmp/vinci-views',
      '--env', 'PHP_CLI_SERVER_WORKERS=8', '--env', 'PHP_INI_SCAN_DIR=:/tmp/vinci-php', ...caches, '--entrypoint', 'sh', API.image, '-c', start], env);
    await apiWait('The API', names.api, async () => (await fetch(url).then((response) => response.text()).catch(() => '')) === 'ok');
  } catch (error) {
    await apiStop(port);
    throw error;
  }

  return {
    url,
    internalToken: secrets.internalToken,
    artisan: (args) => apiDocker(['exec', names.api, 'php', 'artisan', ...args]),
    sql: (statement) => apiDocker(['exec', names.postgres, 'psql', '--username', 'postgres', '--dbname', API.database, '--no-psqlrc', '--tuples-only',
      '--set', 'ON_ERROR_STOP=1', '--command', statement]),
  };
}

function apiOptions(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    options: {
      port: { type: 'string', default: String(API.port) },
      data: { type: 'string', default: dataDefault },
    },
    allowPositionals: true,
  });

  const port = Number(values.port);

  if (!Number.isInteger(port) || port < 1 || port > 65534) {
    throw new Error(`--port takes the API's port; PostgreSQL takes the next one: ${values.port}`);
  }

  return { port, data: path.resolve(values.data.replace(/^~(?=\/|$)/u, homedir())), positionals };
}

async function apiStartCommand(build: boolean): Promise<void> {
  const { port, data } = apiOptions(process.argv.slice(3));

  await mkdir(data, { recursive: true, mode: 0o700 });

  const stack = await apiStart({
    port,
    data: await realpath(data),
    build,
  });

  console.log(`API: ${stack.url}, PostgreSQL on 127.0.0.1:${port + 1}, data in ${data}. Stop with: bun scripts/api.ts stop --port ${port}`);
}

const commands = {
  // Rebuilds the API image, then starts.
  build: () => apiStartCommand(true),
  start: () => apiStartCommand(false),
  stop: () => apiStop(apiOptions(process.argv.slice(3)).port),
  // bun scripts/api.ts artisan [--port <port>] -- <command> [arguments]
  artisan: async () => {
    const { port, positionals } = apiOptions(process.argv.slice(3));
    const result = await apiRun('docker', ['exec', apiNames(port).api, 'php', 'artisan', ...positionals]);

    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    process.exitCode = result.code;
  },
};

if (import.meta.main) {
  const command = process.argv[2] ?? '';

  if (!(command in commands)) {
    console.error('Usage: bun scripts/api.ts start|build|stop [--port <API port>] [--data <directory>]\n'
      + '       bun scripts/api.ts artisan [--port <API port>] -- <artisan command> [arguments]\n'
      + `  PostgreSQL takes the port after the API's. Defaults: --port ${API.port} --data ${dataDefault}`);
    process.exit(1);
  }

  await commands[command as keyof typeof commands]().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
