import { log } from '@repo/logger/server';
import { match } from 'ts-pattern';
import { auditDriverInsert } from './audit.driver';
import type * as AuditTypes from '../../types/audit.types';

export async function auditActionRecord(deps: AuditTypes.AuditServiceDeps, entry: AuditTypes.AuditEntry): Promise<void> {
  log.info({
    tag: 'hub-audit',
    message: match(entry)
      .with({ kind: 'change' }, () => 'Admin made a change')
      .with({ action: 'outside/load' }, () => 'Admin loaded outside content in a conversation')
      .when(({ action }) => /^(?:routines|todos)\//u.test(action), () => 'Admin read routines or todos')
      .otherwise(() => 'Admin read a conversation'),
    by: entry.by,
    kind: entry.kind,
    action: entry.action,
    detail: entry.detail ?? null,
    user: entry.userId ?? null,
    bot: entry.botId ?? null,
    conversation: entry.conversationId ?? null,
    status: entry.status,
  });

  await auditDriverInsert(deps.config, entry);
}
