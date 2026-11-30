import { auditDriverLastStart } from './audit.driver';
import type * as AuditTypes from '../../types/audit.types';

export async function auditQueryLastStart(deps: AuditTypes.AuditServiceDeps, { by }: AuditTypes.AuditLastStartParams): Promise<string | null> {
  return auditDriverLastStart(deps.config, by).catch(() => null);
}
