import { adminTemplateId } from '@repo/contracts/universal';
import { userAddress, userDaemons } from './user.utils';
import type * as UserTypes from '../../types/user.types';

export async function userQueryTemplate(deps: UserTypes.UserServiceDeps): Promise<UserTypes.UserDaemon | null> {
  const row = (await userDaemons(deps)).find((daemon) => daemon.slug === adminTemplateId);

  return row?.enabled ? userAddress(deps, row.slug) : null;
}
