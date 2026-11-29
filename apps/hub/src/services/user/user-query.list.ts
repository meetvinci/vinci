import { userDaemons, userIsPerson, userListedOf } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export async function userQueryList(deps: UserTypes.UserServiceDeps): Promise<UserTypes.UserListed[]> {
  const people = (await userDaemons(deps)).filter(userIsPerson);
  const states = deps.provisioner.queries.isConfigured() ? await deps.provisioner.queries.states().catch(() => undefined) : undefined;

  return people.map((row) => userListedOf(row, states));
}
