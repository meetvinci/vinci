import { errorSchemas, isAppError } from '@repo/errors/universal';
import { accountsDriverRequest } from './accounts.driver';
import { accountsRecord } from './accounts.utils';
import type * as AccountsTypes from '../../types/accounts.types';
import type { z } from 'zod';

export async function accountsActionCall<T extends z.ZodType>(
  deps: AccountsTypes.AccountsServiceDeps,
  { action, email, userId, by, ...request }: AccountsTypes.AccountsCallParams<T>,
): Promise<z.output<T>> {
  const target = {
    action,
    email,
    userId,
    by,
  };

  try {
    const reply = await accountsDriverRequest(deps.config, request);

    await accountsRecord(deps, { ...target, status: 200 });

    return reply;
  } catch (error) {
    await accountsRecord(deps, { ...target, status: isAppError(error) ? errorSchemas[error.code].status : 502 });

    throw error;
  }
}
