import { z } from 'zod';
import type { AccountsService } from '../services/accounts/accounts.service';
import type { ProvisionerService } from '../services/provisioner/provisioner.service';
import type { AccountsDaemon, AccountsSession } from './accounts.types';
import type { DaemonService } from './daemon.types';
import type { ProvisionerState } from './provisioner.types';

export const userId = z.string().regex(/^[a-z\d][a-z\d-]{0,62}$/u);

const userName = z.string().trim().min(1).max(80).regex(/^\P{Cc}+$/u);

export const userCreateInput = z.strictObject({
  name: userName,
  email: z.email().transform((email) => email.toLowerCase()),
  bots: z.array(z.uuid()).max(50).optional(),
});

export const userUpdateInput = z.strictObject({
  name: userName.optional(),
  enabled: z.boolean().optional(),
  advanced: z.boolean().optional(),
});

export interface UserDaemon {
  id: string;
  daemonUrl: string;
  socketPath: string;
}

export interface User extends UserDaemon {
  email: string;
  name: string | null;
  advanced: boolean;
}

export interface UserListed {
  id: string;
  name: string;
  email: string;
  enabled: boolean;
  advanced: boolean;
  state: ProvisionerState;
}

export type UserAddresses = Partial<Record<string, Omit<UserDaemon, 'id'>>>;

export interface UserServiceParams {
  provisioner: ProvisionerService;
  accounts: AccountsService;
  daemons: DaemonService;
  addresses: UserAddresses | null;
}

export interface UserServiceDeps extends UserServiceParams {
  state: UserState;
}

export interface UserState {
  listed: { at: number; daemons: Promise<AccountsDaemon[]> } | null;
  creating: Promise<void>;
}

export interface UserSessionParams {
  identity: AccountsSession;
}

export interface UserGetParams {
  id: string;
}

export interface UserCreateParams extends z.infer<typeof userCreateInput> {
  by: string;
}

export interface UserUpdateParams extends z.infer<typeof userUpdateInput> {
  id: string;
  by: string;
}

export interface UserRemoveParams {
  id: string;
  by: string;
}

export type UserPasswordParams = UserRemoveParams;

export interface UserUndoCreateParams {
  email: string;
  userId: string;
  by: string;
  account: boolean;
}

export interface UserUndoUpdateParams extends Omit<UserUndoCreateParams, 'account'> {
  changes: z.infer<typeof userUpdateInput>;
  current: AccountsDaemon;
}

export interface UserChanged extends UserListed {
  password?: string;
}

export interface UserPassword {
  password: string;
}

export interface UserRemoved {
  removed: true;
}

export interface UserService {
  queries: {
    session: (params: UserSessionParams) => User | null;
    get: (params: UserGetParams) => Promise<User | null>;
    template: () => Promise<UserDaemon | null>;
    list: () => Promise<UserListed[]>;
    fresh: () => Promise<string[]>;
  };
  actions: {
    create: (params: Omit<UserCreateParams, 'bots'>) => Promise<UserChanged>;
    update: (params: UserUpdateParams) => Promise<UserChanged>;
    remove: (params: UserRemoveParams) => Promise<UserRemoved>;
    password: (params: UserPasswordParams) => Promise<UserPassword>;
    reload: () => void;
  };
}
