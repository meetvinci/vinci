import type { CredentialsGetParams, CredentialsServiceDeps } from '../../types/credentials.types';

export async function credentialsQueryHas({ store }: CredentialsServiceDeps, params: CredentialsGetParams): Promise<boolean> {
  return store.credentials.has(params.key);
}
