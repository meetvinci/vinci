import type { CredentialsServiceDeps, CredentialsSetParams } from '../../types/credentials.types';

export async function credentialsActionSet({ store }: CredentialsServiceDeps, params: CredentialsSetParams): Promise<void> {
  await store.credentials.set(params);
}
