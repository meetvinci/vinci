import type { SettingsRecord, SettingsServiceDeps } from '../../types/settings.types';

export async function settingsActionEnsure({ store }: SettingsServiceDeps, record: SettingsRecord) {
  return store.settings.ensure(record);
}
