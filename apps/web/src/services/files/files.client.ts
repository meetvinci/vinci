import { fileDetail, fileEntryFiles, filePage, filePassagePage, fileReceipt, fileSearchResult, fileSummary } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelRequest, dataModelRetry } from '@/services/data-model/data-model.utils';
import { filesSearchBody, filesSearchUnits } from '@/services/files-search/files-search.utils';
import { teamXsrfHeaders } from '@/services/team/team.utils';
import { FILES } from './files.constants';
import { filesContentUrl, filesSave } from './files.utils';
import type * as FilesTypes from '@/types/files.types';
import type * as UniversalTypes from '@repo/contracts/universal';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';

export function filesListQuery({ isTrashed }: Pick<FilesTypes.FilesListParams, 'isTrashed'>) {
  return infiniteQueryOptions({
    queryKey: [...FILES.queryKey, 'list', { isTrashed }],
    queryFn: ({ pageParam, signal }) => dataModelRequest({
      method: 'GET',
      path: `${FILES.path}?page=${String(pageParam)}&per_page=${String(FILES.perPage)}${isTrashed ? '&trashed=1' : ''}`,
      schema: filePage,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (page) => page.next_page,
    refetchInterval: ({ state }) => {
      const pages = state.data?.pages ?? [];
      const isReading = !isTrashed && pages.some((page) => page.data.some((file) => file.status === 'pending'));

      return isReading && Math.max(FILES.pollMs, pages.length * FILES.pollPageMs);
    },
    retry: dataModelRetry,
  });
}

export function filesSummaryQuery() {
  return queryOptions({
    queryKey: [...FILES.queryKey, 'summary'],
    queryFn: ({ signal }) => dataModelRequest({
      method: 'GET',
      path: `${FILES.path}/summary`,
      schema: fileSummary,
      signal,
    }),
    retry: dataModelRetry,
  });
}

export function filesSearchQuery(params: UniversalTypes.FileResultsSearch) {
  const body = filesSearchBody(params);

  return queryOptions({
    queryKey: [...FILES.searchKey, body],
    queryFn: async ({ signal }) => {
      const result = await dataModelRequest({
        method: 'POST',
        path: `${FILES.path}/search`,
        body,
        schema: fileSearchResult,
        signal,
      });

      const files = result.files.map((found) => ({ ...found, hits: found.hits.map((hit) => ({ ...hit, ranges: filesSearchUnits(hit) })) }));

      return { ...result, files };
    },
    refetchInterval: ({ state }) => (state.data?.reading ?? 0) > 0 && FILES.pollSearchMs,
    retry: dataModelRetry,
  });
}

export function filesDetailQuery({ fileId }: FilesTypes.FilesIdParams) {
  return queryOptions({
    queryKey: [...FILES.queryKey, 'detail', fileId],
    queryFn: ({ signal }) => dataModelRequest({
      method: 'GET',
      path: `${FILES.path}/${fileId}`,
      schema: fileDetail,
      signal,
    }),
    refetchInterval: ({ state }) => state.data?.status === 'pending' && FILES.pollMs,
    staleTime: 0,
    retry: dataModelRetry,
  });
}

export function filesPassagesQuery({ id, status }: Pick<UniversalTypes.FileItem, 'id' | 'status'>) {
  return infiniteQueryOptions({
    queryKey: [...FILES.passagesKey, id, status],
    queryFn: ({ pageParam, signal }) => dataModelRequest({
      method: 'GET',
      path: `${FILES.path}/${id}/passages?page=${String(pageParam)}`,
      schema: filePassagePage,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (page) => page.next_page,
    retry: dataModelRetry,
  });
}

export function filesEntryQuery({ entryId }: FilesTypes.FilesEntryParams) {
  return queryOptions({
    queryKey: [...FILES.queryKey, 'entry', entryId],
    queryFn: ({ signal }) => dataModelRequest({
      method: 'GET',
      path: `entries/${String(entryId)}/files`,
      schema: fileEntryFiles,
      signal,
    }),
    staleTime: 0,
    retry: dataModelRetry,
  });
}

export function filesUpdate({ fileId, ...body }: FilesTypes.FilesUpdate) {
  return dataModelRequest({
    method: 'PATCH',
    path: `${FILES.path}/${fileId}`,
    body,
    schema: fileReceipt,
  });
}

export function filesTag({ fileIds, add, remove }: FilesTypes.FilesTagging) {
  return dataModelRequest({
    method: 'PATCH',
    path: `${FILES.path}/bulk`,
    body: { file_ids: fileIds, add_tags: add, remove_tags: remove },
    schema: fileReceipt,
  });
}

export function filesTrash({ fileIds }: FilesTypes.FilesIdsParams) {
  return dataModelRequest({
    method: 'POST',
    path: `${FILES.path}/trash`,
    body: { file_ids: fileIds },
    schema: fileReceipt,
  });
}

export function filesRestore({ fileIds }: FilesTypes.FilesIdsParams) {
  return dataModelRequest({
    method: 'POST',
    path: `${FILES.path}/restore`,
    body: { file_ids: fileIds },
    schema: fileReceipt,
  });
}

export function filesRemove({ fileIds }: FilesTypes.FilesIdsParams) {
  return dataModelRequest({
    method: 'DELETE',
    path: FILES.path,
    body: { file_ids: fileIds },
    schema: fileReceipt,
  });
}

export function filesRetry({ fileId }: FilesTypes.FilesIdParams) {
  return dataModelRequest({
    method: 'POST',
    path: `${FILES.path}/reindex`,
    body: { file_id: fileId },
    schema: fileReceipt,
  });
}

export function filesLink({ fileId, entryId }: FilesTypes.FilesLinkParams) {
  return dataModelRequest({
    method: 'PUT',
    path: `${FILES.path}/${fileId}/entries/${String(entryId)}`,
    body: {},
    schema: fileReceipt,
  });
}

export function filesUnlink({ fileId, entryId }: FilesTypes.FilesLinkParams) {
  return dataModelRequest({
    method: 'DELETE',
    path: `${FILES.path}/${fileId}/entries/${String(entryId)}`,
    schema: fileReceipt,
  });
}

export async function filesDownload({ files }: FilesTypes.FilesDownloadParams): Promise<void> {
  const only = files.length === 1 ? files.at(0) : undefined;

  if (only) {
    filesSave({ name: only.name, url: filesContentUrl({ fileId: only.id, isInline: false }) });
    return;
  }

  const response = await fetch(`${DATA_MODEL.path}${FILES.path}/download`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...teamXsrfHeaders() },
    body: JSON.stringify({ file_ids: files.map((file) => file.id) }),
    cache: 'no-store',
    redirect: 'manual',
  });

  if (!response.ok) {
    throw new Errors.SERVER_UNREACHABLE({ internal: `The data API answered ${String(response.status)} to a download` });
  }

  const url = URL.createObjectURL(await response.blob());
  filesSave({ name: 'files.zip', url });
  setTimeout(() => URL.revokeObjectURL(url), FILES.pollMs);
}

export function filesCache(queryClient: QueryClient, { fileIds, change }: FilesTypes.FilesChange) {
  queryClient.setQueriesData<InfiniteData<UniversalTypes.FilePage>>({ queryKey: [...FILES.queryKey, 'list'] }, (list) => list && {
    ...list,
    pages: list.pages.map((page) => ({ ...page, data: page.data.map((file) => (fileIds.includes(file.id) ? change(file) : file)) })),
  });

  for (const fileId of fileIds) {
    const { queryKey } = filesDetailQuery({ fileId });
    queryClient.setQueryData<UniversalTypes.FileDetail>(queryKey, (file) => file && { ...file, ...change(file), entries: file.entries });
  }
}

export function filesDrop(queryClient: QueryClient, { fileIds }: FilesTypes.FilesIdsParams) {
  queryClient.setQueriesData<InfiniteData<UniversalTypes.FilePage>>({ queryKey: [...FILES.queryKey, 'list'] }, (list) => list && {
    ...list,
    pages: list.pages.map((page) => ({ ...page, data: page.data.filter((file) => !fileIds.includes(file.id)) })),
  });

  queryClient.setQueriesData<UniversalTypes.FileSearchResult>({ queryKey: FILES.searchKey }, (result) => result && {
    ...result,
    files: result.files.filter(({ file }) => !fileIds.includes(file.id)),
  });
}
