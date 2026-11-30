import type { CredentialsServiceDeps } from '../../types/credentials.types';

export async function credentialsQueryList({ store }: CredentialsServiceDeps) {
  return store.credentials.list();
}
