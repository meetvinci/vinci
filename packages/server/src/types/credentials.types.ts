import type { StoreService } from './store.types';

export interface CredentialsServiceDeps {
  store: StoreService;
}

export interface CredentialsGetParams {
  key: string;
}

export interface CredentialsSetParams extends CredentialsGetParams {
  value: string | null;
}
