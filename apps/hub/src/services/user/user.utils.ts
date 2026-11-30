import { adminTemplateId } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { USER } from './user.constants';
import { userDriverSocket } from './user.driver';
import type { AccountsDaemon, AccountsSessionDaemon } from '../../types/accounts.types';
import type { ProvisionerState } from '../../types/provisioner.types';
import type * as UserTypes from '../../types/user.types';

function userSlug(value: string): string {
  return value.normalize('NFKD').toLowerCase().replace(/[^a-z\d]+/gu, '-').slice(0, USER.idMaxLength).replace(/^-+|-+$/gu, '');
}

export function userNewId(name: string, email: string, taken: Set<string>): string {
  const base = userSlug(name) || userSlug(email.split('@')[0] ?? '') || 'user';

  const candidates = Array.from({ length: taken.size + 1 }, (_unused, index) => (index === 0
    ? base
    : `${base.slice(0, USER.idMaxLength - String(index + 1).length - 1).replace(/-+$/u, '')}-${index + 1}`));

  return candidates.find((candidate) => !taken.has(candidate)) ?? base;
}

export function userAddress({ addresses }: UserTypes.UserServiceDeps, id: string): UserTypes.UserDaemon | null {
  if (addresses) {
    const address = addresses[id];

    return address ? { id, ...address } : null;
  }

  return { id, daemonUrl: USER.daemonUrl(id), socketPath: USER.socketPath(id) };
}

export function userDaemons(deps: UserTypes.UserServiceDeps): Promise<AccountsDaemon[]> {
  const { state } = deps;

  if (state.listed && Date.now() - state.listed.at <= USER.reloadCheckMs) {
    return state.listed.daemons;
  }

  const listed = { at: Date.now(), daemons: deps.accounts.queries.daemons() };

  state.listed = listed;
  listed.daemons.catch(() => {
    if (state.listed === listed) {
      state.listed = null;
    }
  });

  return listed.daemons;
}

export function userIsPerson(row: AccountsDaemon): row is AccountsDaemon & { email: string } {
  return !row.removed && row.slug !== adminTemplateId && row.email !== null;
}

export function userRouted(deps: UserTypes.UserServiceDeps, row: AccountsSessionDaemon, email: string): UserTypes.User | null {
  const address = row.enabled ? userAddress(deps, row.slug) : null;

  return address && {
    ...address,
    email,
    name: row.name,
    advanced: row.advanced,
  };
}

export async function userListed(deps: UserTypes.UserServiceDeps, id: string): Promise<UserTypes.UserListed> {
  deps.state.listed = null;

  const row = (await userDaemons(deps)).filter(userIsPerson).find((person) => person.slug === id);
  const states = await deps.provisioner.queries.states().catch(() => undefined);

  if (!row) {
    throw new Errors.INTERNAL_ERROR({ internal: `The API did not list ${id} after changing it` });
  }

  return userListedOf(row, states);
}

export function userListedOf(row: AccountsDaemon & { email: string }, states: Map<string, ProvisionerState> | undefined): UserTypes.UserListed {
  return {
    id: row.slug,
    name: row.name ?? row.slug,
    email: row.email,
    enabled: row.enabled,
    advanced: row.advanced,
    state: states === undefined ? 'unknown' : (states.get(row.slug) ?? 'stopped'),
  };
}

export async function userUndoCreate(deps: UserTypes.UserServiceDeps, params: UserTypes.UserUndoCreateParams): Promise<void> {
  await deps.accounts.actions.undo(params).catch((error: unknown) => log.error({
    tag: 'hub',
    message: 'The provisioner could not start the new person, and the API could not take them back out; remove them in the admin panel',
    user: params.userId,
    error,
  }));
  await deps.provisioner.actions.apply({}).catch((error: unknown) => log.error({
    tag: 'hub',
    message: 'Applying the taken-back create failed: the new person\'s containers may still run until the next apply',
    user: params.userId,
    error,
  }));
}

export async function userUndoUpdate(deps: UserTypes.UserServiceDeps, { changes, current, ...target }: UserTypes.UserUndoUpdateParams): Promise<void> {
  const previous: UserTypes.UserUndoUpdateParams['changes'] = {};

  if (changes.name !== undefined) {
    previous.name = current.name ?? current.slug;
  }

  if (changes.enabled !== undefined) {
    previous.enabled = current.enabled;
  }

  if (changes.advanced !== undefined) {
    previous.advanced = current.advanced;
  }

  await deps.accounts.actions.update({ ...target, changes: previous }).catch((error: unknown) => log.error({
    tag: 'hub',
    message: 'The provisioner could not apply a change, and the API could not take it back',
    user: target.userId,
    error,
  }));
  await deps.provisioner.actions.apply({}).catch((error: unknown) => log.error({
    tag: 'hub',
    message: 'Applying the rolled-back change failed',
    user: target.userId,
    error,
  }));
}

export async function userRevokeDevices(deps: UserTypes.UserServiceDeps, id: string): Promise<void> {
  const daemon = userAddress(deps, id);

  if (!daemon) {
    return;
  }

  try {
    const socket = userDriverSocket((request) => deps.daemons.actions.door({ user: daemon, request }));
    const devices = await socket.devices.list();

    await Promise.all(devices.map((device) => socket.devices.revoke({ id: device.id })));

    log.info({
      tag: 'hub',
      message: 'Revoked the devices of a user',
      user: id,
      devices: devices.length,
    });
  } catch (error) {
    log.warn({
      tag: 'hub',
      message: 'Could not revoke the devices of a user',
      user: id,
      error,
    });
  }
}
