import type { SettingsGetParams, SettingsServiceDeps } from '../../types/settings.types';

export async function settingsQueryGet({ store }: SettingsServiceDeps, { keys }: SettingsGetParams) {
  return store.settings.get(keys);
}
