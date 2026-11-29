import { Errors } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { userDaemons, userIsPerson, userListed, userUndoUpdate } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export async function userActionUpdate(deps: UserTypes.UserServiceDeps, { id, by, ...changes }: UserTypes.UserUpdateParams): Promise<UserTypes.UserChanged> {
  deps.state.listed = null;

  const current = (await userDaemons(deps)).filter(userIsPerson).find((row) => row.slug === id);

  if (!current) {
    throw new Errors.NOT_FOUND({
      resource: 'user',
      resourceId: id,
      internal: `No user ${id}`,
    });
  }

  const target = { email: current.email, userId: id, by };
  const isEnabled = changes.enabled ?? current.enabled;

  await deps.accounts.actions.update({ ...target, changes });

  await deps.provisioner.actions.apply({ id }).catch(async (error: unknown) => {
    deps.state.listed = null;

    if (isEnabled) {
      await userUndoUpdate(deps, {
        ...target,
        changes,
        current,
      });
    }

    throw error;
  });

  log.info({
    tag: 'hub',
    message: 'Admin updated a user',
    by,
    user: id,
    fields: Object.keys(changes),
  });

  return userListed(deps, id);
}
