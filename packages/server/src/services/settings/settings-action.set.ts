import { match } from 'ts-pattern';
import type { SettingsServiceDeps, SettingsSetParams } from '../../types/settings.types';

export async function settingsActionSet({ store }: SettingsServiceDeps, { records }: SettingsSetParams) {
  await match(records.length)
    .when((length) => length > 0, () => store.settings.set(records.map(({ key, value }) => ({ key, value }))))
    .otherwise(() => undefined);
}
