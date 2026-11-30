import { Errors } from '@repo/errors/universal';
import { accountsSessionReply } from '../../types/accounts.types';
import { ACCOUNTS } from './accounts.constants';
import { accountsDriverRequest } from './accounts.driver';
import type * as AccountsTypes from '../../types/accounts.types';

export function accountsQuerySession(
  deps: AccountsTypes.AccountsServiceDeps,
  { cookie, client }: AccountsTypes.AccountsSessionParams,
): Promise<AccountsTypes.AccountsSession> {
  const { config, sessions } = deps;

  if (cookie === '' || cookie.length > ACCOUNTS.sessionCookieMax) {
    return Promise.reject(new Errors.UNAUTHORIZED({ internal: cookie === '' ? 'No login cookie' : 'Oversized login cookie' }));
  }

  const now = Date.now();
  const cached = sessions.get(cookie);

  if (cached && cached.until > now) {
    return cached.identity;
  }

  if (sessions.size >= ACCOUNTS.sessionCacheMax) {
    [...sessions].filter(([, entry]) => entry.until <= now).forEach(([key]) => sessions.delete(key));
  }

  if (sessions.size >= ACCOUNTS.sessionCacheMax) {
    sessions.clear();
  }

  const identity = accountsDriverRequest(config, {
    method: 'GET',
    path: ACCOUNTS.sessionPath,
    session: { cookie, client },
    schema: accountsSessionReply,
  }).then(({ email, admin, daemon }) => {
    entry.email = email.toLowerCase();

    return { email: entry.email, cookie, client, isAdmin: admin, daemon };
  });

  const entry: AccountsTypes.AccountsSessionEntry = { until: now + ACCOUNTS.sessionCacheMs, identity, email: null };

  sessions.set(cookie, entry);
  identity.catch(() => {
    if (sessions.get(cookie) === entry) {
      sessions.delete(cookie);
    }
  });

  return identity;
}
