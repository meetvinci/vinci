import { log } from '@repo/logger/server';
import { ACCOUNTS } from './accounts.constants';
import type * as AccountsTypes from '../../types/accounts.types';

export function accountsDaemonPath(slug: string, suffix = ''): string {
  return `${ACCOUNTS.daemonsPath}/${encodeURIComponent(slug)}${suffix}`;
}

export async function accountsRecord(
  deps: AccountsTypes.AccountsServiceDeps,
  { action, email, userId, by, status }: AccountsTypes.AccountsRecordParams,
): Promise<void> {
  await deps.audit.actions.record({
    by,
    kind: 'change',
    action,
    detail: email,
    userId,
    status,
  }).catch((error: unknown) => log.error({
    tag: 'hub-audit',
    message: 'The audit trail could not record an accounts call; the change stands',
    by,
    action,
    user: userId,
    error,
  }));
}

export function accountsForget({ sessions }: AccountsTypes.AccountsServiceDeps, { email, keep }: AccountsTypes.AccountsForgetParams): void {
  [...sessions].filter(([cookie, entry]) => entry.email === email && cookie !== keep).forEach(([cookie]) => sessions.delete(cookie));
}

export async function accountsWrite<T>(deps: AccountsTypes.AccountsServiceDeps, email: string, call: Promise<T>): Promise<T> {
  try {
    return await call;
  } finally {
    accountsForget(deps, { email });
  }
}
