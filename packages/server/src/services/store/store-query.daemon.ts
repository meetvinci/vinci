import { Errors, isAppError } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { setTimeout as sleep } from 'node:timers/promises';
import { storeDaemon } from '../../types/store.types';
import { STORE } from './store.constants';
import { storeDriverRequest } from './store.driver';
import { storeIsRefused } from './store.utils';
import type { StoreDaemon, StoreServiceParams } from '../../types/store.types';

// SAFETY: at startup the API (through the hub) may not be reachable yet, so the first read is retried every second for STORE.startupWaitMs; a refusal (a wrong or ended token) fails at once.
export async function storeQueryDaemon(params: StoreServiceParams): Promise<StoreDaemon> {
  const deadline = Date.now() + STORE.startupWaitMs;

  const storeQueryDaemonAttempt = async (attempt: number): Promise<StoreDaemon> => {
    try {
      return await storeDriverRequest({
        ...params,
        method: 'GET',
        path: '',
      }, storeDaemon);
    } catch (error) {
      if (storeIsRefused(isAppError(error) ? error : null) || Date.now() + STORE.startupRetryMs > deadline) {
        throw new Errors.INTERNAL_ERROR({ internal: `Cannot start: the daemon store at ${params.url} cannot be used: ${isAppError(error) ? error.internal : String(error)}` });
      }

      if (attempt === 0) {
        log.warn({
          tag: 'store',
          message: `Waiting up to ${STORE.startupWaitMs / 1000} s for the daemon store at ${params.url}`,
          error,
        });
      }

      await sleep(STORE.startupRetryMs);

      return storeQueryDaemonAttempt(attempt + 1);
    }
  };

  return storeQueryDaemonAttempt(0);
}
