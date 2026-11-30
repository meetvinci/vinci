import type { SettingsServiceDeps, SettingsUpdateParams } from '../../types/settings.types';

export async function settingsActionUpdate({ store }: SettingsServiceDeps, params: SettingsUpdateParams) {
  await store.settings.update(params);
}
