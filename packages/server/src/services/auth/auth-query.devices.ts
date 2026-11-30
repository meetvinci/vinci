import type { AuthServiceDeps } from '../../types/auth.types';

export async function authQueryDevices({ store }: AuthServiceDeps) {
  return store.devices.list().map(({ id, name, createdAt }) => ({ id, name, createdAt }));
}
