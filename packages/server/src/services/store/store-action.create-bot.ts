import { storeBot } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreBot, StoreServiceDeps } from '../../types/store.types';

export function storeActionCreateBot(deps: StoreServiceDeps, bot: StoreBot): Promise<StoreBot> {
  return storeWrite(deps, async () => {
    const saved = await storeDriverRequest({
      ...deps,
      method: 'POST',
      path: '/bots',
      body: bot,
    }, storeBot);

    deps.rows.bots.set(saved.id, saved);
    deps.rows.starts.add(saved.id);

    return saved;
  });
}
