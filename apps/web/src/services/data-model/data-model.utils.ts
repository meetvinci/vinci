import { dataBatchResult, dataChoices, dataEntry, dataEntryReads, dataRefusal, dataRelationPage } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { m } from '@repo/i18n/client';
import { getLocale } from '@repo/i18n/runtime';
import { match, P } from 'ts-pattern';
import { teamXsrfHeaders } from '@/services/team/team.utils';
import { DATA_MODEL } from './data-model.constants';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField, DataOption } from '@repo/contracts/universal';
import type { output, ZodType } from 'zod';

export async function dataModelRequest<T extends ZodType>({ method, path, body, schema, signal }: DataModelTypes.DataModelRequest<T>): Promise<output<T>> {
  const response = await fetch(`${DATA_MODEL.path}${path}`, {
    method,
    headers: { 'accept': 'application/json', 'content-type': 'application/json', ...teamXsrfHeaders() },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    redirect: 'manual',
    signal,
  }).catch((error: unknown) => {
    throw match(error)
      .when(() => signal?.aborted === true, (cause) => cause)
      .otherwise((cause) => new Errors.SERVER_UNREACHABLE({ internal: `The hub did not answer ${method} ${path}`, cause }));
  });

  if (!response.ok) {
    const internal = `The data API answered ${String(response.status)} to ${method} ${path}`;
    const reason = dataRefusal.safeParse(await response.json().catch(() => null)).data?.message ?? null;

    throw match(response.status)
      .with(401, () => new Errors.UNAUTHORIZED({ internal }))
      .with(403, () => new Errors.FORBIDDEN({ internal }))
      .with(P.union(404, 409, 413, 422), (status) => new Errors.DATA_REFUSED({
        status,
        reason,
        internal,
      }))
      .otherwise(() => new Errors.SERVER_UNREACHABLE({ internal }));
  }

  return schema.parse(response.status === 204 ? null : await response.json());
}

export function dataModelBatchWrite({ idempotencyKey, operations }: DataModelTypes.DataModelBatchParams) {
  return dataModelRequest({
    method: 'POST',
    path: 'batch/write',
    body: { idempotency_key: idempotencyKey, operations },
    schema: dataBatchResult,
  });
}

export async function dataModelLinkIds({ entryId, field, linkedIds, page = 1 }: DataModelTypes.DataModelLinkParams): Promise<number[]> {
  if (linkedIds.length === 0) {
    return [];
  }

  const { label, direction } = field.settings;
  const other = direction === 'outgoing' ? 'to_entry_id' : 'from_entry_id';

  const search = new URLSearchParams({
    entry_id: String(entryId),
    label,
    direction,
    page: String(page),
  });

  const links = await dataModelRequest({
    method: 'GET',
    path: `relations?${search.toString()}`,
    schema: dataRelationPage,
  });

  const found = links.data.filter((link) => linkedIds.includes(link[other]));

  if (links.next_page === null) {
    return found.map((link) => link.id);
  }

  const rest = await dataModelLinkIds({
    entryId,
    field,
    linkedIds: linkedIds.filter((id) => !found.some((link) => link[other] === id)),
    page: links.next_page,
  });

  return [...found.map((link) => link.id), ...rest];
}

const dataModelEntryQueue = new Map<number, DataModelTypes.DataModelEntryWaiter[]>();

export function dataModelEntryLoad(entryId: number): Promise<DataEntry> {
  const dataModelEntrySettle = (waiters: DataModelTypes.DataModelEntryWaiter[], outcome: DataEntry | Error) => {
    for (const waiter of waiters) {
      match(outcome)
        .with(P.instanceOf(Error), (failure) => waiter.reject(failure))
        .otherwise((entry) => waiter.resolve(entry));
    }
  };

  const dataModelEntryRead = async (waiting: [number, DataModelTypes.DataModelEntryWaiter[]][]): Promise<void> => {
    const reads = await dataModelRequest({
      method: 'POST',
      path: 'batch/read',
      body: {
        operations: waiting.map(([id]) => ({
          op: 'get_entry',
          ref: `entry${String(id)}`,
          args: { entry_id: id, include_archived: true },
        })),
      },
      schema: dataEntryReads,
    }).catch((error: unknown) => match(error)
      .with(P.instanceOf(Error), (cause) => cause)
      .otherwise((cause) => new Errors.SERVER_UNREACHABLE({ internal: 'The entries could not be read', cause })));

    const isOversized = reads instanceof Errors.DATA_REFUSED && reads.data.status === 413;
    const only = waiting.at(0);

    if (isOversized && waiting.length > 1) {
      const half = Math.ceil(waiting.length / 2);

      await Promise.all([
        dataModelEntryRead(waiting.slice(0, half)),
        dataModelEntryRead(waiting.slice(half)),
      ]);

      return;
    }

    if (isOversized && only) {
      const [id, waiters] = only;

      dataModelEntrySettle(waiters, await dataModelRequest({
        method: 'GET',
        path: `entries/${String(id)}?include_archived=1`,
        schema: dataEntry,
      }).catch((error: unknown) => match(error)
        .with(P.instanceOf(Error), (cause) => cause)
        .otherwise((cause) => new Errors.SERVER_UNREACHABLE({ internal: `Entry ${String(id)} could not be read`, cause }))));

      return;
    }

    const results = new Map(reads instanceof Error ? [] : reads.results.map((result) => [result.ref, result]));

    for (const [id, waiters] of waiting) {
      dataModelEntrySettle(waiters, match(results.get(`entry${String(id)}`))
        .with({ data: P.nonNullable }, ({ data }) => data)
        .with({ error: P.string }, ({ error: reason }) => new Errors.DATA_REFUSED({
          status: 404,
          reason,
          internal: `Entry ${String(id)} could not be read`,
        }))
        .otherwise(() => (reads instanceof Error ? reads : new Errors.SERVER_UNREACHABLE({ internal: `Entry ${String(id)} is missing from the batch` }))));
    }
  };

  const dataModelEntryFlush = () => {
    const waiting = [...dataModelEntryQueue.entries()];
    dataModelEntryQueue.clear();

    for (const start of Array.from({ length: Math.ceil(waiting.length / DATA_MODEL.batchMax) }, (_, index) => index * DATA_MODEL.batchMax)) {
      void dataModelEntryRead(waiting.slice(start, start + DATA_MODEL.batchMax));
    }
  };

  return new Promise((resolve, reject) => {
    if (dataModelEntryQueue.size === 0) {
      setTimeout(dataModelEntryFlush, DATA_MODEL.loadDelayMs);
    }

    dataModelEntryQueue.set(entryId, [...(dataModelEntryQueue.get(entryId) ?? []), { resolve, reject }]);
  });
}

export function dataModelRetry(failureCount: number, error: Error): boolean {
  return failureCount < 2 && error instanceof Errors.SERVER_UNREACHABLE;
}

export function dataModelIsMissing(error: Error | null): boolean {
  return error instanceof Errors.DATA_REFUSED && error.data.status === 404;
}

export function dataModelProblem({ error, failed }: DataModelTypes.DataModelProblemParams): string {
  return match(error)
    .with(P.instanceOf(Errors.DATA_REFUSED), ({ data }) => match(data.reason)
      .with(P.string, (reason) => m.data_model_problem_reason({ failed, reason }))
      .otherwise(() => failed))
    .with(P.instanceOf(Errors.UNAUTHORIZED), () => m.data_model_problem_signed_out({ failed }))
    .with(P.instanceOf(Errors.SERVER_UNREACHABLE), () => m.data_model_problem_unreachable({ failed }))
    .otherwise(() => failed);
}

export function dataModelKey({ label, taken, fallback }: DataModelTypes.DataModelKeyParams): string {
  const slug = label
    .normalize('NFKD')
    .replace(/[̀-ͯ]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '');

  const base = match(slug)
    .with('', () => fallback)
    .when((value) => /^[a-z]/u.test(value), (value) => value)
    .otherwise((value) => `${fallback}_${value}`);

  const stem = base.slice(0, DATA_MODEL.keyMax - 5).replace(/_+$/u, '');
  const candidates = [stem, ...Array.from({ length: 9999 }, (_, index) => `${stem}_${String(index + 2)}`)];

  return candidates.find((candidate) => !taken.includes(candidate)) ?? stem;
}

export function dataModelEntryPatched({ entry, patch }: DataModelTypes.DataModelEntryPatch): DataEntry {
  return {
    ...entry,
    name: patch.name ?? entry.name,
    values: { ...entry.values, ...patch.values },
    related: { ...entry.related, ...patch.related },
  };
}

export function dataModelRelationFields(fields: DataField[]): DataModelTypes.DataModelRelationField[] {
  return fields.flatMap((field) => (field.kind === 'relation' ? [field] : []));
}

export function dataModelReverseField({ field, target }: DataModelTypes.DataModelReverseParams): DataModelTypes.DataModelRelationField | undefined {
  return dataModelRelationFields(target?.fields ?? []).find((candidate) => candidate.settings.label === field.settings.label
    && candidate.settings.direction !== field.settings.direction
    && candidate.settings.target_table_key === field.table_key);
}

export function dataModelFieldIsEmpty({ entry, field }: DataModelTypes.DataModelFieldEntry): boolean {
  return match(field.kind)
    .with('relation', () => dataModelValueLinks(entry.related[field.field_key]).length === 0)
    .with('boolean', () => false)
    .otherwise(() => dataModelValueIsEmpty(entry.values[field.field_key]));
}

function dataModelCommitKeys({ patch }: DataModelTypes.DataModelEntryCommit): string[] {
  return [
    ...(patch.name === undefined ? [] : [DATA_MODEL.nameColumn]),
    ...Object.keys(patch.values ?? {}),
    ...Object.keys(patch.related ?? {}),
  ];
}

export function dataModelEntryFailures(attempts: DataModelTypes.DataModelEntryAttempt[]): DataModelTypes.DataModelEntryFailure[] {
  const latest = new Map<string, DataModelTypes.DataModelEntryAttempt>();

  for (const attempt of attempts) {
    for (const key of dataModelCommitKeys(attempt.commit)) {
      latest.set(`${String(attempt.entry.id)}:${key}`, attempt);
    }
  }

  return [...new Set(latest.values())].flatMap(({ id, entry, error, commit }) => (error ? [{
    id,
    entry,
    keys: dataModelCommitKeys(commit),
    commit,
    error,
  }] : []));
}

export function dataModelListMerged<T>({ before, after, current }: DataModelTypes.DataModelListMerge<T>): T[] {
  const kept = current.filter((item) => after.includes(item) || !before.includes(item));

  return [...kept, ...after.filter((item) => !before.includes(item) && !kept.includes(item))];
}

export function dataModelRetryCommit({ current, failure }: DataModelTypes.DataModelRetryParams): DataModelTypes.DataModelEntryCommit {
  const { entry, commit } = failure;

  const related = Object.fromEntries(Object.entries(commit.patch.related ?? {}).map(([key, wanted]) => [key, Array.isArray(wanted) ? dataModelListMerged({
    before: dataModelValueLinks(entry.related[key]),
    after: wanted,
    current: dataModelValueLinks(current.related[key]),
  }) : wanted]));

  const values = Object.fromEntries(Object.entries(commit.patch.values ?? {}).map(([key, wanted]) => [key, Array.isArray(wanted) ? dataModelListMerged({
    before: dataModelValueOptions(entry.values[key]),
    after: dataModelValueOptions(wanted),
    current: dataModelValueOptions(current.values[key]),
  }) : wanted]));

  return { ...commit, patch: { ...commit.patch, values, related } };
}

export function dataModelMissing({ fields, draft }: DataModelTypes.DataModelMissingParams): DataField[] {
  return fields.filter((field) => field.required && match(field.kind)
    .with('relation', () => dataModelValueLinks(draft.related[field.field_key]).length === 0)
    .with('boolean', () => false)
    .otherwise(() => dataModelValueIsEmpty(draft.values[field.field_key])));
}

export function dataModelRelationOperations(create: DataModelTypes.DataModelRelationCreate): DataModelTypes.DataModelBatchOperation[] {
  const { table, target, tables, ...draft } = create;

  const fieldKey = dataModelKey({
    label: draft.label,
    taken: table.fields.map((field) => field.field_key),
    fallback: 'field',
  });

  const isSelf = target.table_key === table.table_key;

  const reverseKey = dataModelKey({
    label: draft.reverseLabel,
    taken: [...target.fields.map((field) => field.field_key), ...(isSelf ? [fieldKey] : [])],
    fallback: 'field',
  });

  const label = dataModelKey({
    label: `${table.table_key}_${fieldKey}_${target.table_key}`,
    taken: tables.flatMap((item) => dataModelRelationFields(item.fields).map((field) => field.settings.label)),
    fallback: 'link',
  });

  return [
    {
      op: 'create_field',
      ref: 'field',
      args: {
        table_key: table.table_key,
        field_key: fieldKey,
        kind: 'relation',
        label: draft.label,
        required: draft.required,
        settings: {
          label,
          direction: 'outgoing',
          target_table_key: target.table_key,
          many: draft.many,
        },
      },
    },
    {
      op: 'create_field',
      ref: 'reverse',
      args: {
        table_key: target.table_key,
        field_key: reverseKey,
        kind: 'relation',
        label: draft.reverseLabel,
        settings: {
          label,
          direction: 'incoming',
          target_table_key: table.table_key,
          many: draft.reverseMany,
        },
      },
    },
  ];
}

export function dataModelSwapped<T>({ items, index, other }: DataModelTypes.DataModelSwapParams<T>): T[] {
  return items.map((item, position) => match(position)
    .with(index, () => items[other])
    .with(other, () => items[index])
    .otherwise(() => item));
}

export function dataModelOptionAdded({ options, label }: DataModelTypes.DataModelOptionAdd): DataOption[] {
  const name = label.trim();

  return name === '' ? options : [...options, {
    value: dataModelKey({
      label: name,
      taken: options.map((option) => option.value),
      fallback: 'option',
    }),
    label: name,
    color: DATA_MODEL.colors[options.length % DATA_MODEL.colors.length],
  }];
}

export function dataModelOptionsMerged({ before, after, current }: DataModelTypes.DataModelListMerge<DataOption>): DataOption[] {
  const kept = after.flatMap((option) => {
    const original = before.find((candidate) => candidate.value === option.value);
    const fresh = current.find((candidate) => candidate.value === option.value);
    const isTouched = !original || original.label !== option.label || original.color !== option.color;

    return match({ isTouched, fresh })
      .with({ isTouched: true }, () => [option])
      .with({ fresh: P.nonNullable }, (untouched) => [untouched.fresh])
      .otherwise(() => []);
  });

  const added = current.filter((option) => [...before, ...after].every((candidate) => candidate.value !== option.value));

  return [...kept, ...added];
}

export function dataModelValueLinks(links: DataModelTypes.DataModelLinks | undefined): number[] {
  return match(links)
    .with(P.number, (id) => [id])
    .with(P.array(P.number), (ids) => ids)
    .otherwise(() => []);
}

export function dataModelValueIsEmpty(value: DataModelTypes.DataModelValue | undefined): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

export function dataModelValueOptions(value: DataModelTypes.DataModelValue | undefined): string[] {
  return [dataChoices.safeParse(value).data ?? []].flat();
}

export function dataModelValueText({ kind, value }: DataModelTypes.DataModelValueTextParams): string {
  return match({ kind, value })
    .with({ kind: 'datetime', value: P.string }, ({ value: stamp }) => {
      const date = new Date(stamp);

      return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    })
    .with({ value: P.union(P.string, P.number) }, ({ value: scalar }) => String(scalar))
    .otherwise(() => '');
}

export function dataModelValueParse({ kind, text }: DataModelTypes.DataModelValueParseParams): DataModelTypes.DataModelValue | undefined {
  const trimmed = text.trim();

  return match({ kind, trimmed })
    .with({ trimmed: '' }, () => null)
    .with({ kind: 'number' }, () => {
      const amount = Number(trimmed);

      return Number.isFinite(amount) ? amount : undefined;
    })
    .with({ kind: 'date' }, () => (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed) && !Number.isNaN(new Date(`${trimmed}T00:00:00Z`).getTime()) ? trimmed : undefined))
    .with({ kind: 'datetime' }, () => {
      const date = new Date(trimmed);

      return Number.isNaN(date.getTime()) ? undefined : date.toISOString().replace(/\.\d{3}Z$/u, 'Z');
    })
    .with({ kind: 'url' }, () => {
      const address = /^[a-z][a-z0-9+.-]*:/iu.test(trimmed) ? trimmed : `https://${trimmed}`;

      return URL.canParse(address) && /^https?:/iu.test(address) ? address : undefined;
    })
    .with({ kind: 'text' }, () => text)
    .otherwise(() => trimmed);
}

export function dataModelValueFormat({ kind, value }: DataModelTypes.DataModelValueTextParams): string {
  return match({ kind, value })
    .with({ value: P.nullish }, () => '')
    .with({ kind: 'number', value: P.number }, ({ value: amount }) => new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 20 }).format(amount))
    .with({ kind: 'date', value: P.string }, ({ value: day }) => {
      const date = new Date(`${day}T00:00:00Z`);

      return Number.isNaN(date.getTime()) ? day : new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
    })
    .with({ kind: 'datetime', value: P.string }, ({ value: stamp }) => {
      const date = new Date(stamp);

      return Number.isNaN(date.getTime()) ? stamp : new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    })
    .with({ value: P.union(P.string, P.number) }, ({ value: scalar }) => String(scalar))
    .otherwise(({ value: other }) => JSON.stringify(other));
}

export function dataModelLabelKind(kind: DataModelTypes.DataModelKind): string {
  return match(kind)
    .with('text', () => m.data_model_kind_text())
    .with('number', () => m.data_model_kind_number())
    .with('boolean', () => m.data_model_kind_boolean())
    .with('date', () => m.data_model_kind_date())
    .with('datetime', () => m.data_model_kind_datetime())
    .with('url', () => m.data_model_kind_url())
    .with('select', () => m.data_model_kind_select())
    .with('multi_select', () => m.data_model_kind_multi_select())
    .with('relation', () => m.data_model_kind_relation())
    .exhaustive();
}
