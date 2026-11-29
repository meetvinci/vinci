import { log } from '@repo/logger/server';
import type * as AdminTypes from '../../types/admin.types';

export async function adminActionAdd(deps: AdminTypes.AdminServiceDeps, { email, by }: AdminTypes.AdminChangeParams): Promise<AdminTypes.AdminChanged> {
  const { password } = await deps.accounts.actions.addAdmin({ email, by });

  log.info({
    tag: 'hub',
    message: 'Admin added an admin',
    by,
    admin: email,
  });

  return { password };
}
