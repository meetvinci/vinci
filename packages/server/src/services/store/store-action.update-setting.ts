import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreSettingUpdateParams } from '../../types/store.types';

// SAFETY: the new value is computed from this daemon's own value inside the write, so a write repeated after a 412 starts from the rows read again, never from the ones the API replaced.
export function storeActionUpdateSetting(deps: StoreServiceDeps, { key, change }: StoreSettingUpdateParams): Promise<void> {
  return storeWrite(deps, async () => {
    const value = change(deps.rows.settings.get(key));

    await storeDriverRequest({
      ...deps,
      method: 'PUT',
      path: '/settings',
      body: { records: [{ key, value }], updatedAt: Date.now(), modes: deps.rows.global.modes },
    }, storeEmpty);

    deps.rows.settings.set(key, value);
  });
}
