import { log } from '@repo/logger/server';
import type * as AdminTypes from '../../types/admin.types';

export async function adminActionRemove(deps: AdminTypes.AdminServiceDeps, { email, by }: AdminTypes.AdminChangeParams): Promise<void> {
  await deps.accounts.actions.removeAdmin({ email, by });

  log.info({
    tag: 'hub',
    message: 'Admin removed an admin',
    by,
    admin: email,
  });
}
