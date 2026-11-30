import type { StoreServiceDeps, StoreSetting, StoreSettingsGetParams } from '../../types/store.types';

export function storeQuerySettings(deps: StoreServiceDeps, { keys }: StoreSettingsGetParams): StoreSetting[] {
  return keys.flatMap((key) => {
    const value = deps.rows.global.settings.has(key) ? deps.rows.global.settings.get(key) : deps.rows.settings.get(key);

    return value === null || value === undefined ? [] : [{ key, value }];
  });
}
