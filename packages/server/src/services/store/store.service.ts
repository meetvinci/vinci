import { log } from '@repo/logger/server';
import { storeActionArrangeBots } from './store-action.arrange-bots';
import { storeActionArrangeSections } from './store-action.arrange-sections';
import { storeActionClearStart } from './store-action.clear-start';
import { storeActionCreateBot } from './store-action.create-bot';
import { storeActionCreateSection } from './store-action.create-section';
import { storeActionEnsureSetting } from './store-action.ensure-setting';
import { storeActionGrant } from './store-action.grant';
import { storeActionLoad } from './store-action.load';
import { storeActionMarkRead } from './store-action.mark-read';
import { storeActionReadCredential } from './store-action.read-credential';
import { storeActionRedeem } from './store-action.redeem';
import { storeActionReload } from './store-action.reload';
import { storeActionRemoveBot } from './store-action.remove-bot';
import { storeActionRemoveDevice } from './store-action.remove-device';
import { storeActionRemoveSection } from './store-action.remove-section';
import { storeActionSetCredential } from './store-action.set-credential';
import { storeActionSetPreference } from './store-action.set-preference';
import { storeActionSetPush } from './store-action.set-push';
import { storeActionSetSettings } from './store-action.set-settings';
import { storeActionSetWebPush } from './store-action.set-web-push';
import { storeActionUpdateBots } from './store-action.update-bots';
import { storeActionUpdateSection } from './store-action.update-section';
import { storeActionUpdateSetting } from './store-action.update-setting';
import { storeQueryDaemon } from './store-query.daemon';
import { storeQueryOwnSettings } from './store-query.own-settings';
import { storeQuerySettings } from './store-query.settings';
import { STORE } from './store.constants';
import type { StoreService, StoreServiceDeps, StoreServiceParams } from '../../types/store.types';

// SAFETY: cache rules. The daemon writes its rows in the API itself (the admin panel writes through its owner socket), except the API's copy of the global values when a section is switched to overridden, so every table is read once at startup and then served from memory, and again when the section modes change.
// SAFETY: every write waits in one queue and changes memory only from what the API answered or was sent (store.utils.ts); after a failed write that may have reached the API, every table is read again, and while that fails the store is stale: the next write or credential read reads first.
// SAFETY: credential values are read on first use and kept; pairing grants are never kept, since only the API counts wrong PINs and expiry.
// SAFETY: the global rows are the one thing another writer changes (an admin saving the template), so they are read again on the hub's call (reload) and every STORE.globalReloadMs; a key they name hides this daemon's own row.
export async function makeStoreService(params: StoreServiceParams): Promise<StoreService> {
  const daemon = await storeQueryDaemon(params);

  const deps: StoreServiceDeps = {
    ...params,
    rows: {
      settings: new Map(),
      credentials: new Map(),
      values: new Map(),
      devices: new Map(),
      bots: new Map(),
      starts: new Set(),
      preferences: new Map(),
      sections: new Map(),
      global: { modes: [], settings: new Map(), credentials: new Map(), values: new Map() },
    },
    queue: { current: Promise.resolve() },
    stale: { isStale: false },
    reloaded: new Set(),
  };

  await storeActionLoad(deps);

  setInterval(() => {
    storeActionReload(deps).catch((error: unknown) => log.warn({
      tag: 'store',
      message: 'Cannot read the global settings again; keeping the ones read before',
      error,
    }));
  }, STORE.globalReloadMs).unref();

  return {
    daemon,
    isStale: () => deps.stale.isStale,
    reload: () => storeActionReload(deps),
    onReload: (listener) => {
      deps.reloaded.add(listener);

      return () => {
        deps.reloaded.delete(listener);
      };
    },
    settings: {
      get: (keys) => storeQuerySettings(deps, { keys }),
      own: (keys) => storeQueryOwnSettings(deps, { keys }),
      set: (records) => storeActionSetSettings(deps, { records }),
      update: (change) => storeActionUpdateSetting(deps, change),
      ensure: (record) => storeActionEnsureSetting(deps, record),
    },
    credentials: {
      list: () => {
        const { credentials } = deps.rows.global;

        return [
          ...[...deps.rows.credentials.values()].filter(({ key }) => !credentials.has(key)),
          ...[...credentials.values()].flatMap((row) => (row ? [row] : [])),
        ].sort((a, b) => a.key.localeCompare(b.key));
      },
      has: (key) => (deps.rows.global.credentials.has(key) ? Boolean(deps.rows.global.credentials.get(key)) : deps.rows.credentials.has(key)),
      get: (key) => storeActionReadCredential(deps, { key }),
      set: (credential) => storeActionSetCredential(deps, credential),
    },
    devices: {
      list: () => [...deps.rows.devices.values()].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
      byTokenHash: (tokenHash) => [...deps.rows.devices.values()].find((device) => device.tokenHash === tokenHash),
      remove: (id) => storeActionRemoveDevice(deps, { id }),
      setPush: (push) => storeActionSetPush(deps, push),
      setWebPush: (webPush) => storeActionSetWebPush(deps, webPush),
    },
    pairing: {
      grant: (grant) => storeActionGrant(deps, grant),
      redeem: (redeem) => storeActionRedeem(deps, redeem),
    },
    bots: {
      list: () => [...deps.rows.bots.values()].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
      get: (id) => deps.rows.bots.get(id),
      create: (bot) => storeActionCreateBot(deps, bot),
      update: (changes) => storeActionUpdateBots(deps, { changes }),
      remove: (id) => storeActionRemoveBot(deps, { id }),
      isStartPending: (id) => deps.rows.starts.has(id),
      clearStart: (id) => storeActionClearStart(deps, { id }),
    },
    preferences: {
      list: () => [...deps.rows.preferences.values()],
      get: (botId) => deps.rows.preferences.get(botId),
      set: (preference) => storeActionSetPreference(deps, preference),
      markRead: (read) => storeActionMarkRead(deps, read),
      arrange: (arrangement) => storeActionArrangeBots(deps, arrangement),
    },
    sections: {
      list: () => [...deps.rows.sections.values()].sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id)),
      get: (id) => deps.rows.sections.get(id),
      create: (section) => storeActionCreateSection(deps, section),
      update: (section) => storeActionUpdateSection(deps, section),
      remove: (id) => storeActionRemoveSection(deps, { id }),
      arrange: (ids) => storeActionArrangeSections(deps, { ids }),
    },
  };
}
