import { log } from '@repo/logger/server';
import { storeGlobal } from '../../types/store.types';
import { storeActionLoad } from './store-action.load';
import { storeGlobalRows } from './store-global.utils';
import { storeDriverRequest } from './store.driver';
import { storeQueue } from './store.utils';
import type { StoreServiceDeps } from '../../types/store.types';

// SAFETY: the global rows change without this daemon writing (an admin saves the template), so they are read again on the hub's call and on a timer.
// SAFETY: a section that switched mode may have had the template's values copied into this daemon's own rows by the API, so every table is read again then.
export function storeActionReload(deps: StoreServiceDeps): Promise<void> {
  return storeQueue(deps, async () => {
    const next = storeGlobalRows(await storeDriverRequest({
      ...deps,
      method: 'GET',
      path: '/global',
    }, storeGlobal), deps.rows.global);

    if (next.modes.join(' ') === deps.rows.global.modes.join(' ')) {
      deps.rows.global = next;
    } else {
      await storeActionLoad(deps);
    }

    for (const listener of deps.reloaded) {
      try {
        listener();
      } catch (error) {
        log.error({
          tag: 'store',
          message: 'A listener of the global settings reload failed',
          error,
        });
      }
    }
  });
}
