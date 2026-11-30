import * as StoreTypes from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import type { StoreServiceDeps } from '../../types/store.types';

export async function storeActionLoad(deps: StoreServiceDeps): Promise<void> {
  const [settings, credentials, devices, bots, starts, preferences, sections] = await Promise.all([
    storeDriverRequest({
      ...deps,
      method: 'GET',
      path: '/settings',
    }, StoreTypes.storeSettings),
    storeDriverRequest({
      ...deps,
      method: 'GET',
      path: '/credentials',
    }, StoreTypes.storeCredentials),
    storeDriverRequest({
      ...deps,
      method: 'GET',
      path: '/devices',
    }, StoreTypes.storeDevices),
    storeDriverRequest({
      ...deps,
      method: 'GET',
      path: '/bots',
    }, StoreTypes.storeBots),
    storeDriverRequest({
      ...deps,
      method: 'GET',
      path: '/bot-starts',
    }, StoreTypes.storeBotStarts),
    storeDriverRequest({
      ...deps,
      method: 'GET',
      path: '/bot-preferences',
    }, StoreTypes.storeBotPreferences),
    storeDriverRequest({
      ...deps,
      method: 'GET',
      path: '/sidebar-sections',
    }, StoreTypes.storeSidebarSections),
  ]);

  deps.rows = {
    settings: new Map(settings.map(({ key, value }) => [key, value])),
    credentials: new Map(credentials.map((row) => [row.key, row])),
    values: new Map(),
    devices: new Map(devices.map((row) => [row.id, row])),
    bots: new Map(bots.map((row) => [row.id, row])),
    starts: new Set(starts),
    preferences: new Map(preferences.map((row) => [row.botId, row])),
    sections: new Map(sections.map((row) => [row.id, row])),
  };
}
