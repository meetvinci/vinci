import { adminAuditEntry, adminAuditKind } from '@repo/contracts/universal';
import { z } from 'zod';
import { userId } from './user.types';
import type { AdminAuditEntry } from '@repo/contracts/universal';

export const auditListInput = z.strictObject({
  cursor: z.uuid().optional(),
  by: z.email().transform((email) => email.toLowerCase()).optional(),
  user: userId.optional(),
  kind: adminAuditKind.optional(),
});

export const auditCreated = z.object({ id: z.uuid() });

export const auditEntries = z.object({ entries: z.array(adminAuditEntry) });

export const auditLastStart = z.object({ id: z.uuid().nullable() });

export type AuditListInput = z.infer<typeof auditListInput>;

export type AuditEntry = Omit<AdminAuditEntry, 'id' | 'createdAt' | 'detail' | 'userId' | 'botId' | 'conversationId'> & Partial<Pick<AdminAuditEntry, 'detail' | 'userId' | 'botId' | 'conversationId'>>;

export interface AuditLastStartParams {
  by: string;
}

export interface AuditServiceParams {
  url: string;
  token: string;
}

export interface AuditServiceDeps {
  config: AuditServiceParams;
}
