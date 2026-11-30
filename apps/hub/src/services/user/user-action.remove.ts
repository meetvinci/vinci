import { Errors } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { userDaemons, userIsPerson, userRevokeDevices } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export async function userActionRemove(deps: UserTypes.UserServiceDeps, { id, by }: UserTypes.UserRemoveParams): Promise<UserTypes.UserRemoved> {
  deps.state.listed = null;

  const current = (await userDaemons(deps)).filter(userIsPerson).find((row) => row.slug === id);

  if (!current) {
    throw new Errors.NOT_FOUND({
      resource: 'user',
      resourceId: id,
      internal: `No user ${id}`,
    });
  }

  await userRevokeDevices(deps, id);
  await deps.accounts.actions.remove({
    email: current.email,
    userId: id,
    by,
  });
  deps.state.listed = null;
  await deps.provisioner.actions.apply({});

  log.info({
    tag: 'hub',
    message: 'Admin removed a user; the data volume is kept',
    by,
    user: id,
  });

  return { removed: true };
}
