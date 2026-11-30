import { storeBots } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreBotsUpdateParams, StoreServiceDeps } from '../../types/store.types';

export function storeActionUpdateBots(deps: StoreServiceDeps, { changes }: StoreBotsUpdateParams): Promise<void> {
  return storeWrite(deps, async () => {
    const saved = await storeDriverRequest({
      ...deps,
      method: 'PATCH',
      path: '/bots',
      body: { bots: changes },
    }, storeBots);

    for (const bot of saved) {
      deps.rows.bots.set(bot.id, bot);
    }
  });
}
