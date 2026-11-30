import type { StoreServiceDeps, StoreSetting, StoreSettingsGetParams } from '../../types/store.types';

export function storeQueryOwnSettings(deps: StoreServiceDeps, { keys }: StoreSettingsGetParams): StoreSetting[] {
  return keys.flatMap((key) => {
    const value = deps.rows.settings.get(key);

    return value === undefined ? [] : [{ key, value }];
  });
}
