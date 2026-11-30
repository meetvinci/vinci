import { dataEntry, dataEntryPage, dataField, dataFields, dataRemoved, dataTableDetail, dataTableReads, dataTables } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { match, P } from 'ts-pattern';
import { DATA_MODEL } from './data-model.constants';
import { dataModelBatchWrite, dataModelEntryFailures, dataModelEntryLoad, dataModelLinkIds, dataModelListMerged, dataModelOptionsMerged, dataModelRelationFields, dataModelRequest, dataModelRetry, dataModelValueLinks, dataModelValueOptions } from './data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataEntryPage, DataTableDetail } from '@repo/contracts/universal';
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';

export function dataModelEntriesKey({ tableKey }: DataModelTypes.DataModelTableParams): QueryKey {
  return [...DATA_MODEL.queryKey, 'entries', tableKey];
}

export function dataModelTablesQuery() {
  return queryOptions({
    queryKey: [...DATA_MODEL.queryKey, 'tables'],
    queryFn: ({ signal }) => dataModelRequest({
      method: 'GET',
      path: 'tables',
      schema: dataTables,
      signal,
    }),
    retry: dataModelRetry,
  });
}

export function dataModelSchemaQuery() {
  return queryOptions({
    queryKey: [...DATA_MODEL.queryKey, 'schema'],
    queryFn: async ({ signal }): Promise<DataTableDetail[]> => {
      const tables = await dataModelRequest({
        method: 'GET',
        path: 'tables',
        schema: dataTables,
        signal,
      });

      const starts = Array.from({ length: Math.ceil(tables.length / DATA_MODEL.batchMax) }, (_, index) => index * DATA_MODEL.batchMax);

      const reads = await Promise.all(starts.map((start) => dataModelRequest({
        method: 'POST',
        path: 'batch/read',
        body: {
          operations: tables.slice(start, start + DATA_MODEL.batchMax).map((table) => ({
            op: 'get_table',
            ref: table.table_key,
            args: { table_key: table.table_key },
          })),
        },
        schema: dataTableReads,
        signal,
      })));

      return reads.flatMap((read) => read.results).flatMap((result) => match(result)
        .with({ data: P.nonNullable }, ({ data }) => [data])
        .otherwise(() => []));
    },
    retry: dataModelRetry,
  });
}

export function dataModelTableQuery({ tableKey }: DataModelTypes.DataModelTableParams) {
  return queryOptions({
    queryKey: [...DATA_MODEL.queryKey, 'tables', tableKey],
    queryFn: ({ signal }) => dataModelRequest({
      method: 'GET',
      path: `tables/${tableKey}`,
      schema: dataTableDetail,
      signal,
    }),
    retry: dataModelRetry,
  });
}

export function dataModelEntriesQuery({ tableKey, ...filter }: DataModelTypes.DataModelEntriesParams) {
  return infiniteQueryOptions({
    queryKey: [...dataModelEntriesKey({ tableKey }), filter],
    queryFn: ({ pageParam, signal }) => dataModelRequest({
      method: 'POST',
      path: 'entries/query',
      body: {
        ...filter,
        name_mode: 'contains',
        table_key: tableKey,
        page: pageParam,
      },
      schema: dataEntryPage,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (page) => page.next_page,
    retry: dataModelRetry,
  });
}

export function dataModelSheetQuery({ tableKey, search }: DataModelTypes.DataModelSheetParams) {
  return dataModelEntriesQuery({
    tableKey,
    state: search.archived === true ? 'archived' : 'active',
    name: search.query === '' ? undefined : search.query,
    sort: search.sort,
    order: search.order,
  });
}

export function dataModelEntryQuery({ entryId }: DataModelTypes.DataModelEntryParams) {
  return queryOptions({
    queryKey: [...DATA_MODEL.queryKey, 'entry', entryId],
    queryFn: () => dataModelEntryLoad(entryId),
    retry: dataModelRetry,
  });
}

export function dataModelTableCreate(body: DataModelTypes.DataModelTableCreate) {
  return dataModelRequest({
    method: 'POST',
    path: 'tables',
    body,
    schema: dataTableDetail,
  });
}

export function dataModelTableUpdate({ tableKey, ...body }: DataModelTypes.DataModelTableParams & DataModelTypes.DataModelTableInput) {
  return dataModelRequest({
    method: 'PATCH',
    path: `tables/${tableKey}`,
    body,
    schema: dataTableDetail,
  });
}

export function dataModelFieldCreate({ tableKey, ...body }: DataModelTypes.DataModelTableParams & DataModelTypes.DataModelFieldCreate) {
  return dataModelRequest({
    method: 'POST',
    path: `tables/${tableKey}/fields`,
    body,
    schema: dataField,
  });
}

export async function dataModelFieldUpdate({ tableKey, fieldKey, options, ...body }: DataModelTypes.DataModelFieldUpdate) {
  const fresh = options && await dataModelRequest({
    method: 'GET',
    path: `tables/${tableKey}`,
    schema: dataTableDetail,
  });

  const current = match(fresh?.fields.find((field) => field.field_key === fieldKey))
    .with({ kind: P.union('select', 'multi_select') }, ({ settings }) => settings.options)
    .otherwise(() => options?.before ?? []);

  return dataModelRequest({
    method: 'PATCH',
    path: `tables/${tableKey}/fields/${fieldKey}`,
    body: { ...body, settings: options && { options: dataModelOptionsMerged({ ...options, current }) } },
    schema: dataField,
  });
}

export function dataModelFieldsReorder({ tableKey, fieldKeys }: DataModelTypes.DataModelReorderParams) {
  return dataModelRequest({
    method: 'PUT',
    path: `tables/${tableKey}/fields/order`,
    body: { field_keys: fieldKeys },
    schema: dataFields,
  });
}

export function dataModelEntryArchive({ entryId }: DataModelTypes.DataModelEntryParams) {
  return dataModelRequest({
    method: 'DELETE',
    path: `entries/${String(entryId)}`,
    schema: dataRemoved,
  });
}

export function dataModelEntryRestore({ entryId }: DataModelTypes.DataModelEntryParams) {
  return dataModelRequest({
    method: 'POST',
    path: `entries/${String(entryId)}/restore`,
    body: {},
    schema: dataEntry,
  });
}

export async function dataModelFieldRemove({ tableKey, fieldKey, pair, idempotencyKey }: DataModelTypes.DataModelFieldRemoval) {
  if (!pair) {
    return dataModelRequest({
      method: 'DELETE',
      path: `tables/${tableKey}/fields/${fieldKey}`,
      schema: dataRemoved,
    });
  }

  await dataModelBatchWrite({
    idempotencyKey,
    operations: [{ tableKey, fieldKey }, pair].map((field, index) => ({
      op: 'delete_field',
      ref: `field${String(index)}`,
      args: { table_key: field.tableKey, field_key: field.fieldKey },
    })),
  });

  return null;
}

export async function dataModelTableRemove({ tableKey, fields, idempotencyKey }: DataModelTypes.DataModelTableRemoval) {
  if (fields.length === 0) {
    return dataModelRequest({
      method: 'DELETE',
      path: `tables/${tableKey}`,
      schema: dataRemoved,
    });
  }

  await dataModelBatchWrite({
    idempotencyKey,
    operations: [
      ...fields.map((field, index) => ({
        op: 'delete_field',
        ref: `field${String(index)}`,
        args: { table_key: field.tableKey, field_key: field.fieldKey },
      })),
      {
        op: 'delete_table',
        ref: 'table',
        args: { table_key: tableKey },
      },
    ],
  });

  return null;
}

export async function dataModelEntrySave({ entry, patch, fields, moves = [], idempotencyKey }: DataModelTypes.DataModelEntryEdit): Promise<DataEntry | null> {
  const choices = fields.filter((field) => field.kind === 'multi_select' && Object.hasOwn(patch.values ?? {}, field.field_key));

  const fresh = choices.length > 0 ? await dataModelRequest({
    method: 'GET',
    path: `entries/${String(entry.id)}`,
    schema: dataEntry,
  }) : entry;

  const merged = choices.length > 0 ? {
    ...patch,
    values: {
      ...patch.values,
      ...Object.fromEntries(choices.map(({ field_key: key }) => [key, dataModelListMerged({
        before: dataModelValueOptions(entry.values[key]),
        after: dataModelValueOptions(patch.values?.[key]),
        current: dataModelValueOptions(fresh.values[key]),
      })])),
    },
  } : patch;

  const lists = dataModelRelationFields(fields).filter((field) => field.settings.many && Object.hasOwn(merged.related ?? {}, field.field_key));

  if (moves.length === 0 && lists.length === 0) {
    return dataModelRequest({
      method: 'PATCH',
      path: `entries/${String(entry.id)}`,
      body: merged,
      schema: dataEntry,
    });
  }

  const listKeys = lists.map((field) => field.field_key);
  const related = Object.fromEntries(Object.entries(merged.related ?? {}).filter(([key]) => !listKeys.includes(key)));
  const rest = { ...merged, related };
  const hasRest = rest.name !== undefined || [rest.values ?? {}, related].some((part) => Object.keys(part).length > 0);

  const changes = lists.map((field) => {
    const before = dataModelValueLinks(entry.related[field.field_key]);
    const after = dataModelValueLinks(merged.related?.[field.field_key]);

    return {
      field,
      added: after.filter((id) => !before.includes(id)),
      removed: before.filter((id) => !after.includes(id)),
    };
  });

  const removedIds = await Promise.all(changes.map(({ field, removed }) => dataModelLinkIds({
    entryId: entry.id,
    field,
    linkedIds: removed,
  })));

  const operations: DataModelTypes.DataModelBatchOperation[] = [
    ...moves.map((move, index) => ({
      op: 'update_entry',
      ref: `move${String(index)}`,
      args: { entry_id: move.entryId, related: { [move.fieldKey]: entry.id } },
    })),
    ...removedIds.flat().map((relationId) => ({
      op: 'delete_relation',
      ref: `unlink${String(relationId)}`,
      args: { relation_id: relationId },
    })),
    ...changes.flatMap(({ field, added }) => added.map((id) => ({
      op: 'create_relation',
      ref: `link_${String(lists.indexOf(field))}_${String(id)}`,
      args: {
        label: field.settings.label,
        from_entry_id: field.settings.direction === 'outgoing' ? entry.id : id,
        to_entry_id: field.settings.direction === 'outgoing' ? id : entry.id,
      },
    }))),
    ...(hasRest ? [{
      op: 'update_entry',
      ref: 'entry',
      args: { entry_id: entry.id, ...rest },
    }] : []),
  ];

  if (operations.length > 0) {
    await dataModelBatchWrite({ idempotencyKey, operations });
  }

  return null;
}

export async function dataModelEntryAdd({ table, draft: { moves, ...draft }, link, idempotencyKey }: DataModelTypes.DataModelEntryNew): Promise<DataEntry> {
  const body = { table_key: table.table_key, ...draft };

  const { results } = await dataModelBatchWrite({
    idempotencyKey,
    operations: [
      {
        op: 'create_entry',
        ref: 'entry',
        args: body,
      },
      ...moves.map((move, index) => ({
        op: 'update_entry',
        ref: `move${String(index)}`,
        args: { entry_id: move.entryId, related: { [move.fieldKey]: { ref: 'entry' } } },
      })),
      ...(link ? [{
        op: 'create_relation',
        ref: 'link',
        args: {
          label: link.field.settings.label,
          from_entry_id: link.field.settings.direction === 'outgoing' ? link.entry.id : { ref: 'entry' },
          to_entry_id: link.field.settings.direction === 'outgoing' ? { ref: 'entry' } : link.entry.id,
        },
      }] : []),
    ],
  });

  const entryId = results.find((result) => result.ref === 'entry')?.id;

  if (entryId === undefined) {
    throw new Errors.SERVER_UNREACHABLE({ internal: 'The batch did not return the new entry' });
  }

  const dataModelEntryRead = () => dataModelRequest({
    method: 'GET',
    path: `entries/${String(entryId)}`,
    schema: dataEntry,
  });

  return dataModelEntryRead().catch(dataModelEntryRead).catch(() => ({
    ...body,
    id: entryId,
    deleted_at: null,
  }));
}

export function dataModelEntryScope({ entryId }: DataModelTypes.DataModelEntryParams) {
  return { id: `${DATA_MODEL.editKey.join(':')}:${String(entryId)}` };
}

export function dataModelEntryAttempt(
  queryClient: QueryClient,
  { mutationId }: DataModelTypes.DataModelEntryAttemptParams,
): DataModelTypes.DataModelEntryAttempt[] {
  const state = queryClient.getMutationCache().find<DataEntry | null, Error, DataModelTypes.DataModelEntryEdit>({
    mutationKey: DATA_MODEL.editKey,
    predicate: (mutation) => mutation.mutationId === mutationId,
  })?.state;

  return state?.variables ? [{
    id: mutationId,
    idempotencyKey: state.variables.idempotencyKey,
    entry: state.variables.entry,
    status: state.status,
    error: state.error,
    commit: { patch: state.variables.patch, moves: state.variables.moves },
  }] : [];
}

export function dataModelEntryAttempts(queryClient: QueryClient): DataModelTypes.DataModelEntryAttempt[] {
  return queryClient.getMutationCache()
    .findAll({ mutationKey: DATA_MODEL.editKey })
    .flatMap(({ mutationId }) => dataModelEntryAttempt(queryClient, { mutationId }));
}

export function dataModelEntryPrune(queryClient: QueryClient, { dismissed }: DataModelTypes.DataModelEntryPrune) {
  const cache = queryClient.getMutationCache();
  const attempts = dataModelEntryAttempts(queryClient);
  const failed = dataModelEntryFailures(attempts).flatMap((failure) => (dismissed.includes(failure.id) ? [] : [failure.id]));
  const settled = attempts.flatMap((attempt) => (attempt.status === 'pending' || failed.includes(attempt.id) ? [] : [attempt.id]));

  for (const mutation of cache.findAll({ mutationKey: DATA_MODEL.editKey, predicate: ({ mutationId }) => settled.includes(mutationId) })) {
    cache.remove(mutation);
  }
}

export function dataModelEntriesRefresh(queryClient: QueryClient, { tableKeys, busyTables, busyIds }: DataModelTypes.DataModelEntriesRefresh) {
  const cached = queryClient.getQueryCache().findAll({ queryKey: [...DATA_MODEL.queryKey, 'entries'] }).map((query) => String(query.queryKey.at(2)));

  return Promise.all([
    ...[...new Set(tableKeys ?? cached)].map((tableKey) => queryClient.invalidateQueries({
      queryKey: dataModelEntriesKey({ tableKey }),
      refetchType: busyTables.includes(tableKey) ? 'none' : 'active',
    })),
    queryClient.invalidateQueries({ queryKey: [...DATA_MODEL.queryKey, 'entry'], predicate: (query) => !busyIds.includes(Number(query.queryKey.at(2))) }),
  ]);
}

export function dataModelEntryCache(queryClient: QueryClient, { tableKey, entryId, change }: DataModelTypes.DataModelEntryChange) {
  queryClient.setQueriesData<InfiniteData<DataEntryPage>>({ queryKey: dataModelEntriesKey({ tableKey }) }, (list) => list && {
    ...list,
    pages: list.pages.map((page) => ({ ...page, data: page.data.map((entry) => (entry.id === entryId ? change(entry) : entry)) })),
  });

  queryClient.setQueryData<DataEntry>(dataModelEntryQuery({ entryId }).queryKey, (entry) => entry && change(entry));
}

export function dataModelEntryDrop(queryClient: QueryClient, { tableKey, entryId }: DataModelTypes.DataModelEntryRemoval) {
  queryClient.setQueriesData<InfiniteData<DataEntryPage>>({ queryKey: dataModelEntriesKey({ tableKey }) }, (list) => list && {
    ...list,
    pages: list.pages.map((page) => ({ ...page, data: page.data.filter((entry) => entry.id !== entryId) })),
  });
}

export function dataModelEntryAppend(queryClient: QueryClient, { queryKey, entry }: DataModelTypes.DataModelEntryAddition) {
  queryClient.setQueryData<InfiniteData<DataEntryPage>>(queryKey, (list) => list && {
    ...list,
    pages: list.pages.map((page, index) => (index === list.pages.length - 1 ? { ...page, data: [...page.data, entry] } : page)),
  });
}

export async function dataModelEntryRefresh(queryClient: QueryClient, { tableKey, entryId }: DataModelTypes.DataModelEntryRemoval) {
  const entry = await queryClient.fetchQuery({ ...dataModelEntryQuery({ entryId }), staleTime: 0 }).catch(() => null);

  if (entry) {
    dataModelEntryCache(queryClient, {
      tableKey,
      entryId,
      change: () => entry,
    });
  }
}
