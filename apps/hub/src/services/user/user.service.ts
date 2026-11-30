import { userActionCreate } from './user-action.create';
import { userActionPassword } from './user-action.password';
import { userActionReload } from './user-action.reload';
import { userActionRemove } from './user-action.remove';
import { userActionUpdate } from './user-action.update';
import { userQueryFresh } from './user-query.fresh';
import { userQueryGet } from './user-query.get';
import { userQueryList } from './user-query.list';
import { userQuerySession } from './user-query.session';
import { userQueryTemplate } from './user-query.template';
import type * as UserTypes from '../../types/user.types';

export function makeUserService(services: UserTypes.UserServiceParams): UserTypes.UserService {
  const deps: UserTypes.UserServiceDeps = {
    ...services,
    state: {
      listed: null,
      creating: Promise.resolve(),
    },
  };

  return {
    queries: {
      session: (input) => userQuerySession(deps, input),
      get: (input) => userQueryGet(deps, input),
      list: () => userQueryList(deps),
      fresh: () => userQueryFresh(deps),
      template: () => userQueryTemplate(deps),
    },
    actions: {
      create: (input) => userActionCreate(deps, input),
      update: (input) => userActionUpdate(deps, input),
      remove: (input) => userActionRemove(deps, input),
      password: (input) => userActionPassword(deps, input),
      reload: () => userActionReload(deps),
    },
  };
}
