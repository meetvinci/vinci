import { serverHealth } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { lstat, realpath } from 'node:fs/promises';
import { dirname } from 'node:path';
import { DAEMON } from './daemon.constants';

export async function daemonDriverHealth(url: string): Promise<string | null> {
  const response = await fetch(new URL('/health', url), { signal: AbortSignal.timeout(DAEMON.healthTimeoutMs) }).catch(() => null);
  const health = serverHealth.safeParse(response?.ok ? await response.json().catch(() => null) : null);

  return health.data?.id ?? null;
}

export async function daemonDriverSocket(socketPath: string, request: Request): Promise<Response> {
  const entry = await lstat(socketPath).catch(() => null);
  const folder = await realpath(dirname(socketPath)).catch(() => null);

  if (!entry?.isSocket() || folder !== dirname(socketPath)) {
    throw new Errors.SERVER_UNREACHABLE({ internal: `Owner socket ${socketPath} is not a socket at its configured real path` });
  }

  return fetch(request, { unix: socketPath, redirect: 'manual' });
}
