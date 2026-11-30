import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { STORE } from './store.constants';
import type { StoreDriverParams } from '../../types/store.types';
import type { z } from 'zod';

// SAFETY: a refusal becomes the typed error the services already throw (404 NOT_FOUND, 409 CONFLICT, another 4xx an INTERNAL_ERROR opening with STORE.refused); anything else, an unreachable API included, is an INTERNAL_ERROR naming the call, never a default value.
export async function storeDriverRequest<T extends z.ZodType>({ url, token, method, path, body }: StoreDriverParams, schema: T): Promise<z.infer<T>> {
  const headers = new Headers({ authorization: `Bearer ${token}`, accept: 'application/json' });

  if (body !== undefined) {
    headers.set('content-type', 'application/json');
  }

  const response = await fetch(`${url.replace(/\/+$/u, '')}${STORE.prefix}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(STORE.timeoutMs),
  }).catch((error: unknown) => {
    throw new Errors.INTERNAL_ERROR({
      internal: `Cannot reach the API for ${method} ${path}`,
      cause: error instanceof Error ? error : undefined,
    });
  });

  if (!response.ok) {
    await response.body?.cancel();

    throw match(response.status)
      .with(404, () => new Errors.NOT_FOUND())
      .with(409, () => new Errors.CONFLICT())
      .with(412, () => new Errors.INTERNAL_ERROR({ internal: `${STORE.modesChanged}: ${method} ${path}` }))
      .with(401, () => new Errors.INTERNAL_ERROR({ internal: `${STORE.refused} the daemon token (VINCI_API_TOKEN)` }))
      .with(P.number.between(400, 499), (status) => new Errors.INTERNAL_ERROR({ internal: `${STORE.refused} ${method} ${path} (${status})` }))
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
