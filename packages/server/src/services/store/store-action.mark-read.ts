import { storeBotPreference } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreBotPreference, StoreMarkReadParams, StoreServiceDeps } from '../../types/store.types';

// SAFETY: the read position is raised inside the write queue, from the last one saved, so two reads at once never move it back.
export function storeActionMarkRead(deps: StoreServiceDeps, { botId, throughEntryId }: StoreMarkReadParams): Promise<StoreBotPreference> {
  return storeWrite(deps, async () => {
    const saved = await storeDriverRequest({
      ...deps,
      method: 'PUT',
      path: `/bot-preferences/${botId}`,
      body: {
        readThroughEntryId: Math.max(deps.rows.preferences.get(botId)?.readThroughEntryId ?? 0, throughEntryId),
        updatedAt: Date.now(),
      },
    }, storeBotPreference);

    deps.rows.preferences.set(saved.botId, saved);

    return saved;
  });
}
