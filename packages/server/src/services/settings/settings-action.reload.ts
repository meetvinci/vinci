import type { SettingsServiceDeps } from '../../types/settings.types';

export async function settingsActionReload({ store }: SettingsServiceDeps) {
  await store.reload();
}
