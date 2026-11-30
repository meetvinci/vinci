import type { CredentialsGetParams, CredentialsServiceDeps } from '../../types/credentials.types';

export async function credentialsQueryGet({ store }: CredentialsServiceDeps, params: CredentialsGetParams): Promise<string | null> {
  return store.credentials.get(params.key);
}
