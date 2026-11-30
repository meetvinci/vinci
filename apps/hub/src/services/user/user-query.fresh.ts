import { userDaemons, userIsPerson } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export async function userQueryFresh(deps: UserTypes.UserServiceDeps): Promise<string[]> {
  return (await userDaemons(deps)).filter((row) => userIsPerson(row) && row.new).map(({ slug }) => slug);
}
