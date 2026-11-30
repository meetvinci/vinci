import type { StoreService } from './store.types';

export interface SettingsServiceDeps {
  store: StoreService;
}

export interface SettingsRecord {
  key: string;
  value: string;
}

export interface SettingsGetParams {
  keys: string[];
}

export interface SettingsSetParams {
  records: SettingsRecord[];
}

export interface SettingsUpdateParams {
  key: string;
  change: (stored: string | undefined) => string;
}

export type SettingsReloadListener = () => void;
