import { userDaemons, userIsPerson, userRouted } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export async function userQueryGet(deps: UserTypes.UserServiceDeps, { id }: UserTypes.UserGetParams): Promise<UserTypes.User | null> {
  const row = (await userDaemons(deps)).filter(userIsPerson).find((person) => person.slug === id);

  return row ? userRouted(deps, row, row.email) : null;
}
