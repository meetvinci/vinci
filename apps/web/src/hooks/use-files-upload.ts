import { useMutationState, useQueryClient } from '@tanstack/react-query';
import { FILES } from '@/services/files/files.constants';
import { filesUploadRun } from '@/services/files/files.utils';
import type * as FilesTypes from '@/types/files.types';
import type { FileItem } from '@repo/contracts/universal';
import type { MutationOptions } from '@tanstack/react-query';

export function useFilesUpload() {
  const queryClient = useQueryClient();
  const cache = queryClient.getMutationCache();

  const uploads = useMutationState({
    filters: { mutationKey: FILES.uploadKey },
    select: (mutation): FilesTypes.FilesUploadState[] => {
      const { variables } = cache.find<FileItem, Error, FilesTypes.FilesUpload>({
        mutationKey: FILES.uploadKey,
        predicate: ({ mutationId }) => mutationId === mutation.mutationId,
      })?.state ?? {};

      return variables ? [{
        ...variables,
        mutationId: mutation.mutationId,
        status: mutation.state.status,
        error: mutation.state.error,
      }] : [];
    },
  }).flat();

  const options: MutationOptions<FileItem, Error, FilesTypes.FilesUpload> = {
    mutationKey: FILES.uploadKey,
    gcTime: Infinity,
    networkMode: 'always',
    meta: { invalidates: [[...FILES.queryKey]] },
    mutationFn: ({ id, file }) => filesUploadRun({
      file,
      onProgress: (fraction) => queryClient.setQueryData<number>([...FILES.progressKey, id], fraction),
    }),
  };

  const prune = (mutationIds: number[]) => {
    for (const mutation of cache.findAll({ mutationKey: FILES.uploadKey, predicate: ({ mutationId }) => mutationIds.includes(mutationId) })) {
      cache.remove(mutation);
    }
  };

  const upload = (files: File[]) => {
    const isBusy = uploads.some((state) => state.status === 'pending');
    prune(uploads.flatMap((state) => (state.status === 'success' && !isBusy ? [state.mutationId] : [])));

    for (const [index, file] of files.entries()) {
      void cache
        .build(queryClient, { ...queryClient.defaultMutationOptions(options), scope: { id: `${FILES.uploadKey.join(':')}:${String(index % FILES.uploadLanes)}` } })
        .execute({ id: crypto.randomUUID(), file })
        .catch(() => null);
    }
  };

  return {
    uploads,
    upload,
    retry: (state: FilesTypes.FilesUploadState) => {
      prune([state.mutationId]);
      upload([state.file]);
    },
    dismiss: () => prune(uploads.flatMap((state) => (state.status === 'error' ? [state.mutationId] : []))),
  };
}
