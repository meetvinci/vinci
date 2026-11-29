import { accountsAdminsReply, accountsChangedReply, accountsCreateReply, accountsDaemonReply, accountsDaemonsReply, accountsPasswordReply, accountsPutReply, accountsRemovedReply, accountsUndoneReply } from '../../types/accounts.types';
import { accountsActionCall } from './accounts-action.call';
import { accountsQuerySession } from './accounts-query.session';
import { ACCOUNTS } from './accounts.constants';
import { accountsDriverRequest } from './accounts.driver';
import { accountsDaemonPath, accountsForget, accountsWrite } from './accounts.utils';
import type * as AccountsTypes from '../../types/accounts.types';

export function makeAccountsService({ url, token, audit }: AccountsTypes.AccountsServiceParams) {
  const deps: AccountsTypes.AccountsServiceDeps = { config: { url, token }, audit, sessions: new Map() };

  return {
    queries: {
      session: (input: AccountsTypes.AccountsSessionParams) => accountsQuerySession(deps, input),
      daemons: async () => (await accountsDriverRequest(deps.config, {
        method: 'GET',
        path: ACCOUNTS.daemonsPath,
        schema: accountsDaemonsReply,
      })).daemons,
      admins: async () => (await accountsDriverRequest(deps.config, {
        method: 'GET',
        path: ACCOUNTS.adminsPath,
        schema: accountsAdminsReply,
      })).admins,
    },
    actions: {
      create: ({ userId, name, ...target }: AccountsTypes.AccountsCreateParams) => accountsWrite(deps, target.email, accountsActionCall(deps, {
        ...target,
        userId,
        action: 'accounts/create',
        method: 'POST',
        path: ACCOUNTS.daemonsPath,
        body: { slug: userId, name, email: target.email },
        schema: accountsCreateReply,
      })),
      update: ({ userId, changes, ...target }: AccountsTypes.AccountsUpdateParams) => accountsWrite(deps, target.email, accountsActionCall(deps, {
        ...target,
        userId,
        action: 'accounts/update',
        method: 'PATCH',
        path: accountsDaemonPath(userId),
        body: changes,
        schema: accountsDaemonReply,
      })),
      remove: ({ userId, ...target }: AccountsTypes.AccountsDaemonParams) => accountsWrite(deps, target.email, accountsActionCall(deps, {
        ...target,
        userId,
        action: 'accounts/remove',
        method: 'DELETE',
        path: accountsDaemonPath(userId),
        schema: accountsRemovedReply,
      })),
      undo: ({ userId, account, ...target }: AccountsTypes.AccountsUndoParams) => accountsWrite(deps, target.email, accountsActionCall(deps, {
        ...target,
        userId,
        action: 'accounts/undo',
        method: 'POST',
        path: accountsDaemonPath(userId, '/undo'),
        body: { account },
        schema: accountsUndoneReply,
      })),
      addAdmin: (target: AccountsTypes.AccountsAdminParams) => accountsWrite(deps, target.email, accountsActionCall(deps, {
        ...target,
        action: 'accounts/admin',
        method: 'PUT',
        path: `${ACCOUNTS.adminsPath}/${encodeURIComponent(target.email)}`,
        schema: accountsPutReply,
      })),
      removeAdmin: (target: AccountsTypes.AccountsAdminParams) => accountsWrite(deps, target.email, accountsActionCall(deps, {
        ...target,
        action: 'accounts/unadmin',
        method: 'DELETE',
        path: `${ACCOUNTS.adminsPath}/${encodeURIComponent(target.email)}`,
        schema: accountsRemovedReply,
      })),
      password: (target: AccountsTypes.AccountsTarget) => accountsWrite(deps, target.email, accountsActionCall(deps, {
        ...target,
        action: 'accounts/password',
        method: 'POST',
        path: `${ACCOUNTS.usersPath}${encodeURIComponent(target.email)}/password`,
        schema: accountsPasswordReply,
      })),
      change: async ({ token: session, current, password, ...target }: AccountsTypes.AccountsChangeParams) => {
        const reply = await accountsActionCall(deps, {
          ...target,
          action: 'accounts/changed',
          method: 'POST',
          path: ACCOUNTS.passwordPath,
          body: { current, password },
          cookie: `${ACCOUNTS.sessionCookie}=${session}`,
          schema: accountsChangedReply,
        });

        accountsForget(deps, { email: target.email, keep: session });

        return reply;
      },
    },
  };
}

export type AccountsService = ReturnType<typeof makeAccountsService>;
