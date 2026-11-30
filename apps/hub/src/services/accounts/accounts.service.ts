import {
  accountsAdminsReply,
  accountsChangedReply,
  accountsCreateReply,
  accountsDaemonReply,
  accountsDaemonsReply,
  accountsPasswordReply,
  accountsPinsReply,
  accountsPutReply,
  accountsRemovedReply,
  accountsSavedReply,
  accountsSectionsReply,
  accountsStartReply,
  accountsUndoneReply,
} from '../../types/accounts.types';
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
      pins: async () => (await accountsDriverRequest(deps.config, {
        method: 'GET',
        path: ACCOUNTS.pinsPath,
        schema: accountsPinsReply,
      })).pins,
      sections: async () => accountsDriverRequest(deps.config, {
        method: 'GET',
        path: ACCOUNTS.sectionsPath,
        schema: accountsSectionsReply,
      }),
      startSync: async () => (await accountsDriverRequest(deps.config, {
        method: 'GET',
        path: ACCOUNTS.startPath,
        schema: accountsStartReply,
      })).record,
    },
    actions: {
      pin: async ({ userId, serverId }: AccountsTypes.AccountsPinParams) => {
        await accountsDriverRequest(deps.config, {
          method: 'PUT',
          path: `${ACCOUNTS.pinsPath}/${encodeURIComponent(userId)}`,
          body: { server_id: serverId },
          schema: accountsSavedReply,
        });
      },
      saveSections: async (state: object) => {
        await accountsDriverRequest(deps.config, {
          method: 'PUT',
          path: ACCOUNTS.sectionsPath,
          body: state,
          schema: accountsSavedReply,
        });
      },
      adopted: async (slugs: string[]) => {
        await accountsDriverRequest(deps.config, {
          method: 'POST',
          path: ACCOUNTS.adoptedPath,
          body: { slugs },
          schema: accountsSavedReply,
        });
      },
      saveStartSync: async (record: AccountsTypes.AccountsStartRecord) => {
        await accountsDriverRequest(deps.config, {
          method: 'PUT',
          path: ACCOUNTS.startPath,
          body: record,
          schema: accountsSavedReply,
        });
      },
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
