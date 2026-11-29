import { log } from '@repo/logger/server';
import { ACCOUNTS } from './accounts.constants';
import type * as AccountsTypes from '../../types/accounts.types';

export function accountsDaemonPath(slug: string, suffix = ''): string {
  return `${ACCOUNTS.daemonsPath}/${encodeURIComponent(slug)}${suffix}`;
}

export function accountsRecord(deps: AccountsTypes.AccountsServiceDeps, { action, email, userId, by, status }: AccountsTypes.AccountsRecordParams): void {
  try {
    deps.audit.actions.record({
      by,
      kind: 'change',
      action,
      detail: email,
      userId,
      status,
    });
  } catch (error) {
    log.error({
      tag: 'hub-audit',
      message: 'The audit trail could not record an accounts call; the change stands',
      by,
      action,
      user: userId,
      error,
    });
  }
}

export function accountsForget({ sessions }: AccountsTypes.AccountsServiceDeps, { email, keep }: AccountsTypes.AccountsForgetParams): void {
  [...sessions].filter(([token, entry]) => entry.email === email && token !== keep).forEach(([token]) => sessions.delete(token));
}

export async function accountsWrite<T>(deps: AccountsTypes.AccountsServiceDeps, email: string, call: Promise<T>): Promise<T> {
  try {
    return await call;
  } finally {
    accountsForget(deps, { email });
  }
}
