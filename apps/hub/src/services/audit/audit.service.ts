import { auditActionRecord } from './audit-action.record';
import { auditQueryLastStart } from './audit-query.last-start';
import { auditQueryList } from './audit-query.list';
import type * as AuditTypes from '../../types/audit.types';

export function makeAuditService(config: AuditTypes.AuditServiceParams) {
  const deps: AuditTypes.AuditServiceDeps = { config };

  return {
    queries: {
      list: (input: AuditTypes.AuditListInput) => auditQueryList(deps, input),
      lastStart: (params: AuditTypes.AuditLastStartParams) => auditQueryLastStart(deps, params),
    },
    actions: {
      record: (entry: AuditTypes.AuditEntry) => auditActionRecord(deps, entry),
    },
  };
}

export type AuditService = ReturnType<typeof makeAuditService>;
