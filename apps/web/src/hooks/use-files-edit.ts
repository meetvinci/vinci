import { m } from '@repo/i18n/client';
import { toasty } from '@repo/ui/sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { filesRequestProblem } from '@/services/files-request/files-request.utils';
import { filesCache, filesDownload, filesRetry, filesTag, filesUpdate } from '@/services/files/files.client';
import { FILES } from '@/services/files/files.constants';
import type * as FilesTypes from '@/types/files.types';

export function useFilesEdit() {
  const queryClient = useQueryClient();
  const meta = { invalidates: [[...FILES.queryKey]] };

  const patch = async (change: FilesTypes.FilesChange) => {
    await queryClient.cancelQueries({ queryKey: [...FILES.queryKey, 'list'] });
    filesCache(queryClient, change);
  };

  const rename = useMutation({
    mutationKey: FILES.editKey,
    mutationFn: ({ fileId, name }: FilesTypes.FilesRename) => filesUpdate({ fileId, name }),
    meta,
    onMutate: ({ fileId, name }) => patch({ fileIds: [fileId], change: (file) => ({ ...file, name }) }),
    onError: (error) => toasty(filesRequestProblem({ error, failed: m.files_rename_failed() }), '⚠️'),
  });

  const tag = useMutation({
    mutationKey: FILES.editKey,
    mutationFn: filesTag,
    meta,
    onMutate: ({ fileIds, add, remove }) => patch({
      fileIds,
      change: (file) => ({ ...file, tags: [...new Set([...file.tags.filter((tagged) => !remove.includes(tagged)), ...add])] }),
    }),
    onError: (error) => toasty(filesRequestProblem({ error, failed: m.files_tag_failed() }), '⚠️'),
  });

  const retry = useMutation({
    mutationKey: FILES.editKey,
    mutationFn: filesRetry,
    meta,
    onMutate: ({ fileId }) => patch({ fileIds: [fileId], change: (file) => ({ ...file, status: 'pending', notes: [] }) }),
    onError: (error) => toasty(filesRequestProblem({ error, failed: m.files_retry_failed() }), '⚠️'),
  });

  const download = useMutation({
    mutationFn: filesDownload,
    onError: (error) => toasty(filesRequestProblem({ error, failed: m.files_download_failed() }), '⚠️'),
  });

  return {
    rename: rename.mutate,
    tag: tag.mutate,
    retry: retry.mutate,
    download: download.mutate,
    isDownloading: download.isPending,
  };
}
