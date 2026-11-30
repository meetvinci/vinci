import type { SettingsGetParams, SettingsServiceDeps } from '../../types/settings.types';

export async function settingsQueryOwn({ store }: SettingsServiceDeps, { keys }: SettingsGetParams) {
  return store.settings.own(keys);
}
