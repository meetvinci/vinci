import { conversationTarget } from '@repo/contracts/universal';
import { z } from 'zod';
import type { AccountsService } from '../services/accounts/accounts.service';

const adminEmail = z.email().transform((email) => email.toLowerCase());

export const adminInput = z.strictObject({ email: adminEmail });

const adminReadJson = z.string().min(1).max(64 * 1024).transform((text, context) => {
  try {
    return z.json().parse(JSON.parse(text));
  } catch {
    context.addIssue({ code: 'custom', message: 'validation_invalid' });

    return z.NEVER;
  }
});

export const adminReadBody = adminReadJson.pipe(z.object({ json: conversationTarget }));

export const adminWriteBody = adminReadJson.pipe(z.object({ json: z.object({ botId: z.uuid() }) }));

export const adminEmptyReply = adminReadJson.pipe(z.object({ json: z.array(z.json()).length(0) }));

export const adminListBody = z.union([z.literal(''), adminReadJson.pipe(z.object({ json: z.union([z.null(), z.strictObject({})]).optional() }))]);

export interface AdminServiceParams {
  accounts: AccountsService;
}

export type AdminServiceDeps = AdminServiceParams;

export interface AdminEmailParams {
  email: string;
}

export interface AdminChangeParams extends AdminEmailParams {
  by: string;
}

export interface AdminChanged {
  password?: string;
}

export interface AdminService {
  queries: {
    list: () => Promise<string[]>;
  };
  actions: {
    add: (params: AdminChangeParams) => Promise<AdminChanged>;
    remove: (params: AdminChangeParams) => Promise<void>;
  };
}
