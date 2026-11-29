import { Errors } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { USER } from './user.constants';
import { userDaemons, userIsPerson, userListed, userNewId, userUndoCreate } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export async function userActionCreate(deps: UserTypes.UserServiceDeps, { name, email, by }: Omit<UserTypes.UserCreateParams, 'bots'>): Promise<UserTypes.UserChanged> {
  const created = deps.state.creating.then(async () => {
    deps.state.listed = null;

    const rows = await userDaemons(deps);

    if (rows.filter(userIsPerson).some((row) => row.email === email)) {
      throw new Errors.CONFLICT({ internal: `A user already has ${email}` });
    }

    const id = userNewId(name, email, new Set([...rows.map((row) => row.slug), ...deps.daemons.queries.pinned(), ...USER.reservedIds]));
    const target = { email, userId: id, by };
    const account = await deps.accounts.actions.create({ ...target, name });

    await deps.provisioner.actions.apply({ id }).catch(async (error: unknown) => {
      await userUndoCreate(deps, { ...target, account: account.created });
      deps.state.listed = null;
      throw error;
    });

    log.info({
      tag: 'hub',
      message: 'Admin created a user',
      by,
      user: id,
      account: account.created,
    });

    return { ...await userListed(deps, id), password: account.password };
  });

  deps.state.creating = created.then(() => undefined, () => undefined);

  return created;
}
