import { Errors } from '@repo/errors/universal';
import { authTokenHash } from './auth.utils';
import type { AuthServiceDeps, AuthTokenParams } from '../../types/auth.types';

export async function authQueryDevice({ store }: AuthServiceDeps, { token }: AuthTokenParams) {
  const device = store.devices.byTokenHash(await authTokenHash(token));

  if (!device) {
    throw new Errors.UNAUTHORIZED();
  }

  return { id: device.id, name: device.name, createdAt: device.createdAt };
}
