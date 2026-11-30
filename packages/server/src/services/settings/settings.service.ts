import { settingsActionEnsure } from './settings-action.ensure';
import { settingsActionReload } from './settings-action.reload';
import { settingsActionSet } from './settings-action.set';
import { settingsQueryGet } from './settings-query.get';
import { settingsQueryOwn } from './settings-query.own';
import type * as SettingsTypes from '../../types/settings.types';

export function makeSettingsService(deps: SettingsTypes.SettingsServiceDeps) {
  return {
    onReload: (listener: SettingsTypes.SettingsReloadListener) => deps.store.onReload(listener),
    actions: {
      ensure: (params: SettingsTypes.SettingsRecord) => settingsActionEnsure(deps, params),
      set: (params: SettingsTypes.SettingsSetParams) => settingsActionSet(deps, params),
      reload: () => settingsActionReload(deps),
    },
    queries: {
      get: (params: SettingsTypes.SettingsGetParams) => settingsQueryGet(deps, params),
      own: (params: SettingsTypes.SettingsGetParams) => settingsQueryOwn(deps, params),
    },
  };
}

export type SettingsService = ReturnType<typeof makeSettingsService>;
