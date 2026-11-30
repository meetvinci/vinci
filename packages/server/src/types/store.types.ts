import { botFields, conversationWhenBusy, modelSelection } from '@repo/contracts/universal';
import { z } from 'zod';

const storeMs = z.number().int().nonnegative();

export const storeDaemon = z.object({
  id: z.uuid(),
  slug: z.string(),
  hasUser: z.boolean(),
  mcpToken: z.string().nullable(),
});

export const storeSetting = z.object({ key: z.string(), value: z.string() });

const storeCredential = z.object({
  key: z.string(),
  createdAt: storeMs,
  updatedAt: storeMs,
});

export const storeCredentialValue = z.object({ value: z.string() });

export const storeGlobal = z.object({
  sections: z.array(z.object({ section: z.string(), mode: z.string() })),
  settings: z.array(z.object({ key: z.string(), value: z.string().nullable() })),
  credentials: z.array(z.object({
    key: z.string(),
    createdAt: storeMs.nullable(),
    updatedAt: storeMs.nullable(),
  })),
});

export const storeDevice = z.object({
  id: z.uuid(),
  name: z.string(),
  tokenHash: z.string(),
  createdAt: storeMs,
  pushToken: z.string().nullable(),
  pushUrl: z.string().nullable(),
  webPush: z.string().nullable(),
});

export const storeBot = z.object({
  id: z.uuid(),
  name: z.string(),
  handle: z.string(),
  instructions: z.string(),
  ...modelSelection.shape,
  avatar: z.string().nullable(),
  permission: botFields.shape.permission,
  inherit: z.string(),
  fallbackModel: z.string().nullable(),
  sharedSkills: z.string().nullable(),
  sharedMcp: z.string().nullable(),
  disabledSkills: z.string().nullable(),
  createdAt: storeMs,
  updatedAt: storeMs,
});

export const storeBotPreference = z.object({
  botId: z.uuid(),
  isPinned: z.boolean(),
  isHidden: z.boolean(),
  rank: z.number().int().nullable(),
  sectionId: z.uuid().nullable(),
  isMuted: z.boolean(),
  isFullyMuted: z.boolean(),
  mutedUntil: storeMs.nullable(),
  readThroughEntryId: storeMs,
  whenBusy: conversationWhenBusy.nullable(),
  updatedAt: storeMs,
});

export const storeSidebarSection = z.object({
  id: z.uuid(),
  name: z.string(),
  rank: z.number().int(),
  isCollapsed: z.boolean(),
  updatedAt: storeMs,
});

export const storeSettings = z.array(storeSetting);
export const storeCredentials = z.array(storeCredential);
export const storeDevices = z.array(storeDevice);
export const storeBots = z.array(storeBot);
export const storeBotStarts = z.array(z.uuid());
export const storeBotPreferences = z.array(storeBotPreference);
export const storeSidebarSections = z.array(storeSidebarSection);
export const storeEmpty = z.null();
export const storeWebPushSubscription = z.object({ subscription: z.object({ endpoint: z.string() }) });

export type StoreDaemon = z.infer<typeof storeDaemon>;
export type StoreSetting = z.infer<typeof storeSetting>;
export type StoreCredential = z.infer<typeof storeCredential>;
export type StoreGlobal = z.infer<typeof storeGlobal>;
export type StoreDevice = z.infer<typeof storeDevice>;
export type StoreBot = z.infer<typeof storeBot>;
export type StoreBotPreference = z.infer<typeof storeBotPreference>;
export type StoreSidebarSection = z.infer<typeof storeSidebarSection>;

export type StoreBotChanges = Partial<Omit<StoreBot, 'id' | 'createdAt'>> & Pick<StoreBot, 'id' | 'updatedAt'>;
export type StoreBotPreferenceChanges = Partial<Omit<StoreBotPreference, 'botId' | 'updatedAt'>>;
export type StoreSidebarSectionChanges = Partial<Pick<StoreSidebarSection, 'name' | 'isCollapsed'>>;

export interface StoreServiceParams {
  url: string;
  token: string;
}

export interface StoreDriverParams extends StoreServiceParams {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: object;
}

export interface StoreGlobalRows {
  modes: string[];
  settings: Map<string, string | null>;
  credentials: Map<string, StoreCredential | null>;
  values: Map<string, string>;
}

export interface StoreRows {
  settings: Map<string, string>;
  credentials: Map<string, StoreCredential>;
  values: Map<string, string>;
  global: StoreGlobalRows;
  devices: Map<string, StoreDevice>;
  bots: Map<string, StoreBot>;
  starts: Set<string>;
  preferences: Map<string, StoreBotPreference>;
  sections: Map<string, StoreSidebarSection>;
}

export interface StoreServiceDeps extends StoreServiceParams {
  rows: StoreRows;
  queue: { current: Promise<void> };
  stale: { isStale: boolean };
  reloaded: Set<StoreReloadListener>;
}

export type StoreReloadListener = () => void;

export type StoreQueueRun<T> = () => Promise<T>;

export interface StoreRefusal {
  code: string;
  internal: string;
}

export interface StoreWebPushParams {
  id: string;
  webPush: string | null;
  ifEndpoint?: string;
}

export interface StoreDevicePushParams extends Pick<StoreDevice, 'pushToken' | 'pushUrl'> {
  id: string;
}

export type StoreSidebarSectionCreateParams = Omit<StoreSidebarSection, 'isCollapsed' | 'updatedAt'>;

export interface StoreTarget {
  id: string;
}

export interface StoreSettingsGetParams {
  keys: string[];
}

export interface StoreCredentialTarget {
  key: string;
}

export interface StoreArrangement {
  ids: string[];
}

export interface StoreBotsUpdateParams {
  changes: StoreBotChanges[];
}

export interface StoreSettingsSetParams {
  records: StoreSetting[];
}

export interface StoreSettingUpdateParams {
  key: string;
  change: (stored: string | undefined) => string;
}

export interface StoreCredentialSetParams {
  key: string;
  value: string | null;
}

export interface StoreMarkReadParams {
  botId: string;
  throughEntryId: number;
}

export interface StoreSidebarSectionUpdateParams extends StoreSidebarSectionChanges {
  id: string;
}

export interface StoreBotPreferenceSetParams extends StoreBotPreferenceChanges {
  botId: string;
}

export interface StorePairingGrant {
  pinHash: string;
  issuedBy: string | null;
  expiresAt: number;
  now: number;
}

export interface StorePairingRedeem {
  pinHash: string;
  now: number;
  maxFailedAttempts: number;
  device: Pick<StoreDevice, 'id' | 'name' | 'tokenHash' | 'createdAt'>;
}

export interface StoreBotArrangement {
  botIds: string[];
  isPinned: boolean;
  sectionId?: string | null;
}

export interface StoreService {
  daemon: StoreDaemon;
  isStale: () => boolean;
  reload: () => Promise<void>;
  onReload: (listener: StoreReloadListener) => () => void;
  settings: {
    get: (keys: string[]) => StoreSetting[];
    own: (keys: string[]) => StoreSetting[];
    set: (records: StoreSetting[]) => Promise<void>;
    update: (params: StoreSettingUpdateParams) => Promise<void>;
    ensure: (record: StoreSetting) => Promise<StoreSetting>;
  };
  credentials: {
    list: () => StoreCredential[];
    has: (key: string) => boolean;
    get: (key: string) => Promise<string | null>;
    set: (params: StoreCredentialSetParams) => Promise<void>;
  };
  devices: {
    list: () => StoreDevice[];
    byTokenHash: (tokenHash: string) => StoreDevice | undefined;
    remove: (id: string) => Promise<void>;
    setPush: (params: StoreDevicePushParams) => Promise<void>;
    setWebPush: (params: StoreWebPushParams) => Promise<void>;
  };
  pairing: {
    grant: (grant: StorePairingGrant) => Promise<boolean>;
    redeem: (redeem: StorePairingRedeem) => Promise<StoreDevice | null>;
  };
  bots: {
    list: () => StoreBot[];
    get: (id: string) => StoreBot | undefined;
    create: (bot: StoreBot) => Promise<StoreBot>;
    update: (changes: StoreBotChanges[]) => Promise<void>;
    remove: (id: string) => Promise<void>;
    isStartPending: (id: string) => boolean;
    clearStart: (id: string) => Promise<void>;
  };
  preferences: {
    list: () => StoreBotPreference[];
    get: (botId: string) => StoreBotPreference | undefined;
    set: (params: StoreBotPreferenceSetParams) => Promise<StoreBotPreference>;
    markRead: (params: StoreMarkReadParams) => Promise<StoreBotPreference>;
    arrange: (arrangement: StoreBotArrangement) => Promise<void>;
  };
  sections: {
    list: () => StoreSidebarSection[];
    get: (id: string) => StoreSidebarSection | undefined;
    create: (section: StoreSidebarSectionCreateParams) => Promise<StoreSidebarSection>;
    update: (params: StoreSidebarSectionUpdateParams) => Promise<StoreSidebarSection>;
    remove: (id: string) => Promise<void>;
    arrange: (ids: string[]) => Promise<void>;
  };
}
