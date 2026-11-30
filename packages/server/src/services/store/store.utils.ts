import { Errors, isAppError } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { storeWebPushSubscription } from '../../types/store.types';
import { storeActionLoad } from './store-action.load';
import { STORE } from './store.constants';
import type { StoreQueueRun, StoreRefusal, StoreServiceDeps } from '../../types/store.types';

// SAFETY: every write and credential read waits in this one queue, in call order. While the store is stale (below), the call first reads every table again and fails if it cannot.
export function storeQueue<T>(deps: StoreServiceDeps, run: StoreQueueRun<T>): Promise<T> {
  const current = deps.queue.current.then(async () => {
    if (deps.stale.isStale) {
      try {
        await storeActionLoad(deps);
      } catch (reload) {
        throw new Errors.INTERNAL_ERROR({ internal: `The daemon store may hold writes this daemon cannot see, and reading it again failed: ${isAppError(reload) ? reload.internal : String(reload)}` });
      }

      deps.stale.isStale = false;
    }

    return run();
  });

  deps.queue.current = current.then(() => undefined, () => undefined);

  return current;
}

// SAFETY: a write changes memory only after the API answered. A refused write changed nothing; after any other failure it may have, so every table is read again, and when that fails too the store is stale.
// SAFETY: a write sent with section modes the API no longer has (412) changed nothing: the API may have copied global values into this daemon's own rows since. Every table is read again and the write runs once more, recomputed from what was read.
export function storeWrite<T>(deps: StoreServiceDeps, run: StoreQueueRun<T>): Promise<T> {
  return storeQueue(deps, async () => {
    try {
      return await run().catch(async (error: unknown) => {
        if (!storeIsModesChanged(isAppError(error) ? error : null)) {
          throw error;
        }

        log.warn({
          tag: 'store',
          message: 'The section modes changed under a write; reading every table again and writing once more',
          reason: isAppError(error) ? error.internal : undefined,
        });
        await storeActionLoad(deps);

        return run();
      });
    } catch (error) {
      if (!storeIsRefused(isAppError(error) ? error : null)) {
        try {
          await storeActionLoad(deps);
        } catch (reload) {
          deps.stale.isStale = true;
          log.error({
            tag: 'store',
            message: 'Cannot read the daemon store again after a failed write; the next write reads it first',
            error: reload,
          });
        }
      }

      throw error;
    }
  });
}

export function storeIsRefused(error: StoreRefusal | null): boolean {
  return error !== null && (error.code === 'NOT_FOUND' || error.code === 'CONFLICT' || (error.code === 'INTERNAL_ERROR' && error.internal.startsWith(STORE.refused)));
}

export function storeIsModesChanged(error: StoreRefusal | null): boolean {
  return error?.code === 'INTERNAL_ERROR' && error.internal.startsWith(STORE.modesChanged);
}

export function storeWebPushEndpoint(webPush: string | null): string | null {
  return storeWebPushSubscription.safeParse(JSON.parse(webPush ?? 'null')).data?.subscription.endpoint ?? null;
}
