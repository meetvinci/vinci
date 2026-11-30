import { storeBotPreference } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreBotPreference, StoreBotPreferenceSetParams, StoreServiceDeps } from '../../types/store.types';

export function storeActionSetPreference(deps: StoreServiceDeps, { botId, ...changes }: StoreBotPreferenceSetParams): Promise<StoreBotPreference> {
  return storeWrite(deps, async () => {
    const saved = await storeDriverRequest({
      ...deps,
      method: 'PUT',
      path: `/bot-preferences/${botId}`,
      body: { ...changes, updatedAt: Date.now() },
    }, storeBotPreference);

    deps.rows.preferences.set(saved.botId, saved);

    return saved;
  });
}
