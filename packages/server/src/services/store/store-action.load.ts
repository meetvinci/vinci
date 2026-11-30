import * as StoreTypes from '../../types/store.types';
import { storeGlobalRows } from './store-global.utils';
import { storeDriverRequest } from './store.driver';
import type { StoreServiceDeps } from '../../types/store.types';
import type { z } from 'zod';

// SAFETY: the modes are read before the own rows. The API flips a mode and copies the global values into the own rows in one transaction, so own rows read after the modes are never older than them; a mode changed after this read makes the next reload read every table again.
export async function storeActionLoad(deps: StoreServiceDeps): Promise<void> {
  const storeLoadRead = <T extends z.ZodType>(path: string, schema: T) => storeDriverRequest({
    ...deps,
    method: 'GET',
    path,
  }, schema);

  const global = await storeLoadRead('/global', StoreTypes.storeGlobal);

  const [settings, credentials, devices, bots, starts, preferences, sections] = await Promise.all([
    storeLoadRead('/settings', StoreTypes.storeSettings),
    storeLoadRead('/credentials', StoreTypes.storeCredentials),
    storeLoadRead('/devices', StoreTypes.storeDevices),
    storeLoadRead('/bots', StoreTypes.storeBots),
    storeLoadRead('/bot-starts', StoreTypes.storeBotStarts),
    storeLoadRead('/bot-preferences', StoreTypes.storeBotPreferences),
    storeLoadRead('/sidebar-sections', StoreTypes.storeSidebarSections),
  ]);

  deps.rows = {
    settings: new Map(settings.map(({ key, value }) => [key, value])),
    credentials: new Map(credentials.map((row) => [row.key, row])),
    values: new Map(),
    global: storeGlobalRows(global),
    devices: new Map(devices.map((row) => [row.id, row])),
    bots: new Map(bots.map((row) => [row.id, row])),
    starts: new Set(starts),
    preferences: new Map(preferences.map((row) => [row.botId, row])),
    sections: new Map(sections.map((row) => [row.id, row])),
  };
}
