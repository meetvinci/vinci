import { adminActionAdd } from './admin-action.add';
import { adminActionRemove } from './admin-action.remove';
import type * as AdminTypes from '../../types/admin.types';

export function makeAdminService(deps: AdminTypes.AdminServiceParams): AdminTypes.AdminService {
  return {
    queries: {
      list: () => deps.accounts.queries.admins(),
    },
    actions: {
      add: (input) => adminActionAdd(deps, input),
      remove: (input) => adminActionRemove(deps, input),
    },
  };
}
