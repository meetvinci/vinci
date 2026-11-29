import { userRouted } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export function userQuerySession(deps: UserTypes.UserServiceDeps, { identity }: UserTypes.UserSessionParams): UserTypes.User | null {
  return identity.daemon && userRouted(deps, identity.daemon, identity.email);
}
