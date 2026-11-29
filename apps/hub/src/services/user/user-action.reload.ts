import type * as UserTypes from '../../types/user.types';

export function userActionReload(deps: UserTypes.UserServiceDeps): void {
  deps.state.listed = null;
}
