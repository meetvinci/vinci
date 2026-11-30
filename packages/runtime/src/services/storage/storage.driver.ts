import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { STORAGE } from './storage.constants';
import type { StorageDriverParams } from '../../types/storage.types';
import type { z } from 'zod';

// SAFETY: a bot's telemetry in the API (`/internal/daemon/bots/<id>/telemetry`), with the daemon's token; a refusal is NOT_FOUND (the bot is gone) or an INTERNAL_ERROR naming the call, opening with STORAGE.telemetryRefused for any other 4xx but 401, never a default value.
export async function storageDriverRequest<T extends z.ZodType>({ api, method, path, body }: StorageDriverParams, schema: T): Promise<z.infer<T>> {
  const headers = new Headers({ authorization: `Bearer ${api.token}`, accept: 'application/json' });

  if (body !== undefined) {
    headers.set('content-type', 'application/json');
  }

  const response = await fetch(`${api.url.replace(/\/+$/u, '')}${STORAGE.telemetryPrefix}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(STORAGE.telemetryTimeoutMs),
  }).catch((error: unknown) => {
    throw new Errors.INTERNAL_ERROR({
      internal: `Cannot reach the API for ${method} ${path}`,
      cause: error instanceof Error ? error : undefined,
    });
  });

  if (!response.ok) {
    await response.body?.cancel();

    throw match(response.status)
      .with(404, () => new Errors.NOT_FOUND({ resource: 'bot' }))
      .with(401, () => new Errors.INTERNAL_ERROR({ internal: 'The API does not accept the daemon token (VINCI_API_TOKEN)' }))
      .with(P.number.between(400, 499), (status) => new Errors.INTERNAL_ERROR({ internal: `${STORAGE.telemetryRefused} ${method} ${path} (${status})` }))
      .otherwise((status) => new Errors.INTERNAL_ERROR({ internal: `The API answered ${status} to ${method} ${path}` }));
  }

  // SAFETY: a 2xx whose body is not the expected JSON is no answer either.
  try {
    const text = await response.text();

    return schema.parse(text === '' ? null : JSON.parse(text));
  } catch (error) {
    throw new Errors.INTERNAL_ERROR({
      internal: `The API answered ${method} ${path} with an unexpected body`,
      cause: error instanceof Error ? error : undefined,
    });
  }
}
