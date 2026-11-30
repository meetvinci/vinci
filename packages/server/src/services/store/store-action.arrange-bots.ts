import { storeBotPreferences } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreBotArrangement, StoreServiceDeps } from '../../types/store.types';

export function storeActionArrangeBots(deps: StoreServiceDeps, arrangement: StoreBotArrangement): Promise<void> {
  return storeWrite(deps, async () => {
    const saved = await storeDriverRequest({
      ...deps,
      method: 'POST',
      path: '/bot-preferences/arrange',
      body: { ...arrangement, updatedAt: Date.now() },
    }, storeBotPreferences);

    for (const preference of saved) {
      deps.rows.preferences.set(preference.botId, preference);
    }
  });
}
