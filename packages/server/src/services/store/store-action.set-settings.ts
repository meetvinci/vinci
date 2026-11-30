import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreSettingsSetParams } from '../../types/store.types';

export function storeActionSetSettings(deps: StoreServiceDeps, { records }: StoreSettingsSetParams): Promise<void> {
  return storeWrite(deps, async () => {
    await storeDriverRequest({
      ...deps,
      method: 'PUT',
      path: '/settings',
      body: { records, updatedAt: Date.now(), modes: deps.rows.global.modes },
    }, storeEmpty);

    for (const { key, value } of records) {
      deps.rows.settings.set(key, value);
    }
  });
}
