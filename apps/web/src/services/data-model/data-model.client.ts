import { dataEntryAnswer, dataEntryPage, dataFieldAnswer, dataFieldsAnswer, dataRelationAnswer, dataRelationsAnswer, dataRemoved, dataSchema, dataTableAnswer } from '@repo/contracts/universal';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { dataRequest, dataRequestShouldRetry } from '@/services/data-request/data-request.utils';
import { DATA_MODEL } from './data-model.constants';
import { dataModelArchiveFilter, dataModelEntryKey, dataModelEntryPath, dataModelFieldsParam } from './data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataEntryPage } from '@repo/contracts/universal';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';

export function dataModelSchemaQuery() {
  return queryOptions({
    queryKey: DATA_MODEL.schemaKey,
    queryFn: async ({ signal }) => (await dataRequest({
      method: 'GET',
      path: 'schema',
      schema: dataSchema,
      signal,
    })).data,
    retry: dataRequestShouldRetry,
  });
}

export function dataModelEntriesKey({ tableKey }: DataModelTypes.DataModelTableParams) {
  return [...DATA_MODEL.entriesKey, tableKey];
}

export function dataModelSheetQuery({ table, search, fields }: DataModelTypes.DataModelSheetParams) {
  const filter = dataModelArchiveFilter({ table, search });

  return infiniteQueryOptions({
    queryKey: [...dataModelEntriesKey({ tableKey: table.table }), { fields, search }],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({
        fields: fields.join(','),
        limit: String(DATA_MODEL.pageSize),
        offset: String(pageParam),
        meta: 'filter_count',
      });

      if (search.sort) {
        params.set('sort', `${search.order === 'desc' ? '-' : ''}${search.sort}`);
      }

      if (search.query) {
        params.set('search', search.query);
      }

      if (filter) {
        params.set('filter', JSON.stringify(filter));
      }

      return dataRequest({
        method: 'GET',
        path: `entries/${table.table}?${params.toString()}`,
        schema: dataEntryPage,
        signal,
      });
    },
    initialPageParam: 0,
    getNextPageParam: (page, pages) => (page.data.length < DATA_MODEL.pageSize ? undefined : pages.reduce((sum, item) => sum + item.data.length, 0)),
    retry: dataRequestShouldRetry,
  });
}

export function dataModelEntryQueryKey({ tableKey }: DataModelTypes.DataModelTableParams) {
  return [...DATA_MODEL.entryKey, tableKey];
}

export function dataModelEntryQuery({ tableKey, entryKey, fields }: DataModelTypes.DataModelEntryQueryParams) {
  return queryOptions({
    queryKey: [...dataModelEntryQueryKey({ tableKey }), entryKey, fields],
    queryFn: async ({ signal }) => (await dataRequest({
      method: 'GET',
      path: `${dataModelEntryPath({ tableKey, entryKey })}?${dataModelFieldsParam(fields)}`,
      schema: dataEntryAnswer,
      signal,
    })).data,
    retry: dataRequestShouldRetry,
  });
}

export function dataModelPickerQuery({ tableKey, fields, query }: DataModelTypes.DataModelPickerQueryParams) {
  return queryOptions({
    queryKey: [...DATA_MODEL.pickerKey, tableKey, { fields, query }],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ fields: fields.join(','), limit: String(DATA_MODEL.pickerSize) });

      if (query) {
        params.set('search', query);
      }

      return (await dataRequest({
        method: 'GET',
        path: `entries/${tableKey}?${params.toString()}`,
        schema: dataEntryPage,
        signal,
      })).data;
    },
    retry: dataRequestShouldRetry,
  });
}

export async function dataModelRelationCreate(body: DataModelTypes.DataModelRelationCreate) {
  return (await dataRequest({
    method: 'POST',
    path: 'relations',
    body,
    schema: dataRelationsAnswer,
  })).data;
}

export async function dataModelRelationUpdate({ tableKey, fieldKey, schema, meta }: DataModelTypes.DataModelRelationUpdate) {
  return (await dataRequest({
    method: 'PATCH',
    path: `relations/${tableKey}/${fieldKey}`,
    body: { schema, meta },
    schema: dataRelationAnswer,
  })).data;
}

export async function dataModelTableCreate(body: DataModelTypes.DataModelTableCreate) {
  return (await dataRequest({
    method: 'POST',
    path: 'tables',
    body,
    schema: dataTableAnswer,
  })).data;
}

export async function dataModelTableUpdate({ tableKey, meta }: DataModelTypes.DataModelTableUpdate) {
  return (await dataRequest({
    method: 'PATCH',
    path: `tables/${tableKey}`,
    body: { meta },
    schema: dataTableAnswer,
  })).data;
}

export function dataModelTableRemove({ tableKey }: DataModelTypes.DataModelTableParams) {
  return dataRequest({
    method: 'DELETE',
    path: `tables/${tableKey}`,
    schema: dataRemoved,
  });
}

export async function dataModelFieldCreate({ tableKey, body }: DataModelTypes.DataModelFieldCreate) {
  return (await dataRequest({
    method: 'POST',
    path: `fields/${tableKey}`,
    body,
    schema: dataFieldAnswer,
  })).data;
}

export async function dataModelFieldUpdate({ tableKey, fieldKey, schema, meta }: DataModelTypes.DataModelFieldUpdate) {
  return (await dataRequest({
    method: 'PATCH',
    path: `fields/${tableKey}/${fieldKey}`,
    body: { schema, meta },
    schema: dataFieldAnswer,
  })).data;
}

export async function dataModelFieldsReorder({ tableKey, fieldKeys }: DataModelTypes.DataModelFieldsReorder) {
  return (await dataRequest({
    method: 'PATCH',
    path: `fields/${tableKey}`,
    body: fieldKeys.map((field, index) => ({ field, meta: { sort: index + 1 } })),
    schema: dataFieldsAnswer,
  })).data;
}

export function dataModelFieldRemove({ tableKey, fieldKey }: DataModelTypes.DataModelFieldParams) {
  return dataRequest({
    method: 'DELETE',
    path: `fields/${tableKey}/${fieldKey}`,
    schema: dataRemoved,
  });
}

export async function dataModelEntryCreate({ tableKey, fields, data }: DataModelTypes.DataModelEntryCreate) {
  return (await dataRequest({
    method: 'POST',
    path: `entries/${tableKey}?${dataModelFieldsParam(fields)}`,
    body: data,
    schema: dataEntryAnswer,
  })).data;
}

export async function dataModelEntryUpdate({ fields, data, ...entry }: DataModelTypes.DataModelEntryUpdate) {
  return (await dataRequest({
    method: 'PATCH',
    path: `${dataModelEntryPath(entry)}?${dataModelFieldsParam(fields)}`,
    body: data,
    schema: dataEntryAnswer,
  })).data;
}

export function dataModelEntryRemove(entry: DataModelTypes.DataModelEntryParams) {
  return dataRequest({
    method: 'DELETE',
    path: dataModelEntryPath(entry),
    schema: dataRemoved,
  });
}

export function dataModelEntryCache(queryClient: QueryClient, { tableKey, entryKey, change }: DataModelTypes.DataModelEntryChange) {
  const table = queryClient.getQueryData(dataModelSchemaQuery().queryKey)?.tables.find((item) => item.table === tableKey);

  queryClient.setQueriesData<InfiniteData<DataEntryPage>>({ queryKey: dataModelEntriesKey({ tableKey }) }, (list) => list && table && {
    ...list,
    pages: list.pages.map((page) => ({ ...page, data: page.data.map((entry) => (dataModelEntryKey({ table, entry }) === entryKey ? change(entry) : entry)) })),
  });
  queryClient.setQueriesData<DataEntry>({ queryKey: [...dataModelEntryQueryKey({ tableKey }), entryKey] }, (entry) => entry && change(entry));
}

export function dataModelEntryDrop(queryClient: QueryClient, { tableKey, entryKey }: DataModelTypes.DataModelEntryParams) {
  const table = queryClient.getQueryData(dataModelSchemaQuery().queryKey)?.tables.find((item) => item.table === tableKey);

  queryClient.setQueriesData<InfiniteData<DataEntryPage>>({ queryKey: dataModelEntriesKey({ tableKey }) }, (list) => list && table && {
    ...list,
    pages: list.pages.map((page) => ({ ...page, data: page.data.filter((entry) => dataModelEntryKey({ table, entry }) !== entryKey) })),
  });
}

export function dataModelEntryCached(queryClient: QueryClient, { tableKey, entryKey }: DataModelTypes.DataModelEntryParams) {
  const table = queryClient.getQueryData(dataModelSchemaQuery().queryKey)?.tables.find((item) => item.table === tableKey);

  return table && queryClient.getQueriesData<InfiniteData<DataEntryPage>>({ queryKey: dataModelEntriesKey({ tableKey }) })
    .flatMap(([, list]) => list?.pages.flatMap((page) => page.data) ?? [])
    .find((entry) => dataModelEntryKey({ table, entry }) === entryKey);
}

export function dataModelEntryAppend(queryClient: QueryClient, { queryKey, entry }: DataModelTypes.DataModelEntryAddition) {
  queryClient.setQueryData<InfiniteData<DataEntryPage>>(queryKey, (list) => list && {
    ...list,
    pages: list.pages.map((page, index) => (index === list.pages.length - 1 ? { ...page, data: [...page.data, entry] } : page)),
  });
}
