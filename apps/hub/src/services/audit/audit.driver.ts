import { Errors } from '@repo/errors/universal';
import { auditCreated, auditEntries, auditLastStart } from '../../types/audit.types';
import { AUDIT } from './audit.constants';
import type * as AuditTypes from '../../types/audit.types';
import type { AdminAuditEntry } from '@repo/contracts/universal';
import type { z } from 'zod';

async function auditDriverRequest<T extends z.ZodType>(
  config: AuditTypes.AuditServiceParams,
  path: string,
  init: RequestInit,
  schema: T,
): Promise<z.output<T>> {
  const response = await fetch(new URL(path, config.url), {
    ...init,
    headers: { 'authorization': `Bearer ${config.token}`, 'accept': 'application/json', 'content-type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(AUDIT.timeoutMs),
  }).catch((error: unknown) => {
    throw new Errors.ACCOUNTS_UNAVAILABLE({ internal: `The API did not answer ${path}`, cause: error });
  });

  const parsed = schema.safeParse(response.ok ? await response.json().catch(() => null) : null);

  if (!parsed.success) {
    throw new Errors.ACCOUNTS_UNAVAILABLE({ internal: `The API answered ${response.status} to ${path}` });
  }

  return parsed.data;
}

export async function auditDriverInsert(config: AuditTypes.AuditServiceParams, entry: AuditTypes.AuditEntry): Promise<void> {
  await auditDriverRequest(config, AUDIT.path, { method: 'POST', body: JSON.stringify(entry) }, auditCreated);
}

export async function auditDriverList(config: AuditTypes.AuditServiceParams, input: AuditTypes.AuditListInput & { limit: number }): Promise<AdminAuditEntry[]> {
  const search = new URLSearchParams({ limit: String(input.limit) });

  [['cursor', input.cursor], ['by', input.by], ['user', input.user], ['kind', input.kind]].forEach(([name = '', value]) => {
    if (value !== undefined) {
      search.set(name, value);
    }
  });

  return (await auditDriverRequest(config, `${AUDIT.path}?${search}`, { method: 'GET' }, auditEntries)).entries;
}

export async function auditDriverLastStart(config: AuditTypes.AuditServiceParams, by: string): Promise<string | null> {
  return (await auditDriverRequest(config, `${AUDIT.lastStartPath}?${new URLSearchParams({ by })}`, { method: 'GET' }, auditLastStart)).id;
}
