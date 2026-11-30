import { storeSetting } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreSetting } from '../../types/store.types';

export function storeActionEnsureSetting(deps: StoreServiceDeps, record: StoreSetting): Promise<StoreSetting> {
  return storeWrite(deps, async () => {
    const stored = deps.rows.settings.get(record.key);

    if (stored !== undefined) {
      return { key: record.key, value: stored };
    }

    const saved = await storeDriverRequest({
      ...deps,
      method: 'POST',
      path: '/settings/ensure',
      body: { ...record, updatedAt: Date.now(), modes: deps.rows.global.modes },
    }, storeSetting);

    deps.rows.settings.set(saved.key, saved.value);

    return saved;
  });
}
