import { Errors } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { userDaemons, userIsPerson, userRevokeDevices } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export async function userActionPassword(deps: UserTypes.UserServiceDeps, { id, by }: UserTypes.UserPasswordParams): Promise<UserTypes.UserPassword> {
  const current = (await userDaemons(deps)).filter(userIsPerson).find((row) => row.slug === id);

  if (!current) {
    throw new Errors.NOT_FOUND({
      resource: 'user',
      resourceId: id,
      internal: `No user ${id}`,
    });
  }

  const { password } = await deps.accounts.actions.password({
    email: current.email,
    userId: id,
    by,
  });

  await userRevokeDevices(deps, id);

  log.info({
    tag: 'hub',
    message: 'Admin reset the login password of a user',
    by,
    user: id,
  });

  return { password };
}
