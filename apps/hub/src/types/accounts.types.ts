import { z } from 'zod';
import { userId } from './user.types';
import type { AuditService } from '../services/audit/audit.service';

export const accountsPutReply = z.object({ created: z.boolean(), password: z.string().min(1).optional() });

export const accountsPasswordReply = z.object({ password: z.string().min(1) });

const accountsDaemonEntry = z.object({
  slug: userId,
  name: z.string().nullable(),
  enabled: z.boolean(),
  advanced: z.boolean(),
});

export const accountsSessionReply = z.object({
  email: z.email(),
  admin: z.boolean(),
  daemon: accountsDaemonEntry.nullable(),
});

const accountsDaemonRow = accountsDaemonEntry.extend({
  email: z.email().transform((email) => email.toLowerCase()).nullable(),
  removed: z.boolean(),
  new: z.boolean(),
});

export const accountsDaemonsReply = z.object({ daemons: z.array(accountsDaemonRow) });

export const accountsDaemonReply = z.object({ daemon: accountsDaemonRow });

export const accountsCreateReply = accountsDaemonReply.extend({ created: z.boolean(), password: z.string().min(1).optional() });

export const accountsAdminsReply = z.object({ admins: z.array(z.email().transform((email) => email.toLowerCase())) });

export const accountsRemovedReply = z.object({ removed: z.literal(true) });

export const accountsUndoneReply = z.object({ undone: z.literal(true) });

export const accountsPinsReply = z.object({ pins: z.record(userId, z.uuid()) });

export const accountsSectionsReply = z.object({ users: z.record(z.string(), z.json()) });

export const accountsStartReply = z.object({ record: z.object({ version: z.string(), row: z.uuid().nullable() }).nullable() });

export const accountsSavedReply = z.looseObject({});

export const accountsChangedReply = z.object({ changed: z.literal(true) });

export const accountsRefusal = z.object({ seconds: z.number().optional(), error: z.string().optional() });

export type AccountsDaemon = z.infer<typeof accountsDaemonRow>;

export type AccountsSessionDaemon = z.infer<typeof accountsDaemonEntry>;

export interface AccountsServiceParams extends AccountsConfig {
  audit: AuditService;
}

export interface AccountsConfig {
  url: string;
  token: string;
}

export interface AccountsServiceDeps {
  config: AccountsConfig;
  audit: AuditService;
  sessions: Map<string, AccountsSessionEntry>;
}

export interface AccountsSession {
  email: string;
  cookie: string;
  client: AccountsClient;
  isAdmin: boolean;
  daemon: AccountsSessionDaemon | null;
}

export interface AccountsSessionEntry {
  until: number;
  identity: Promise<AccountsSession>;
  email: string | null;
}

export interface AccountsForgetParams {
  email: string;
  keep?: string;
}

export interface AccountsClient {
  userAgent: string | null;
  forwardedFor: string | null;
}

export interface AccountsSessionParams {
  cookie: string;
  client: AccountsClient;
}

export interface AccountsChangeParams extends AccountsTarget, AccountsSessionParams {
  current: string;
  password: string;
}

export interface AccountsTarget {
  email: string;
  userId?: string;
  by: string;
}

export interface AccountsCreateParams extends AccountsTarget {
  userId: string;
  name: string;
}

export interface AccountsUpdateParams extends AccountsTarget {
  userId: string;
  changes: { name?: string; enabled?: boolean; advanced?: boolean };
}

export interface AccountsDaemonParams extends AccountsTarget {
  userId: string;
}

export interface AccountsPinParams {
  userId: string;
  serverId: string;
}

export interface AccountsStartRecord {
  version: string;
  row: string | null;
}

export interface AccountsUndoParams extends AccountsDaemonParams {
  account: boolean;
}

export interface AccountsCallParams<T extends z.ZodType> extends AccountsTarget {
  action: string;
  method: 'GET' | 'PUT' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  body?: object;
  session?: AccountsSessionParams;
  schema: T;
}

export interface AccountsRecordParams extends AccountsTarget {
  action: string;
  status: number;
}

export type AccountsRequest<T extends z.ZodType> = Pick<AccountsCallParams<T>, 'method' | 'path' | 'body' | 'session' | 'schema'>;
