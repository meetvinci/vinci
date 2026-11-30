import { isAppError } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { storeWebPushEndpoint as storeWebPushEndpointSchema } from '../../types/store.types';
import { storeActionLoad } from './store-action.load';
import type { StoreServiceDeps, StoreWriteRun } from '../../types/store.types';

// SAFETY: every write runs in this one queue and changes memory only after the API answered; a refused write (NOT_FOUND, CONFLICT) changed nothing, but after any other failure it may have, so every table is read again before the next write runs.
export function storeWrite<T>(deps: StoreServiceDeps, run: StoreWriteRun<T>): Promise<T> {
  const current = deps.queue.current.then(run).catch(async (error: unknown) => {
    const isRefused = isAppError(error) && (error.code === 'NOT_FOUND' || error.code === 'CONFLICT');

    try {
      await (isRefused ? undefined : storeActionLoad(deps));
    } catch (reload) {
      log.error({
        tag: 'store',
        message: 'Cannot read the daemon store again after a failed write',
        error: reload,
      });
    }

    throw error;
  });

  deps.queue.current = current.then(() => undefined, () => undefined);

  return current;
}

export function storeWebPushEndpoint(webPush: string | null): string | null {
  return storeWebPushEndpointSchema.safeParse(JSON.parse(webPush ?? 'null')).data?.subscription.endpoint ?? null;
}
