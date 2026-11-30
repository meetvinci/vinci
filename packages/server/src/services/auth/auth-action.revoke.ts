import type { AuthRevokeParams, AuthServiceDeps } from '../../types/auth.types';

export async function authActionRevoke({ store, revocations }: AuthServiceDeps, { id }: AuthRevokeParams): Promise<void> {
  await store.devices.remove(id);

  for (const notify of revocations) {
    notify(id);
  }
}
