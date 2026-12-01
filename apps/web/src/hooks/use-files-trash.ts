import { m } from '@repo/i18n/client';
import { toasty } from '@repo/ui/sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { filesRequestProblem } from '@/services/files-request/files-request.utils';
import { filesDrop, filesRestore, filesTrash } from '@/services/files/files.client';
import { FILES } from '@/services/files/files.constants';
import type { FileItem } from '@repo/contracts/universal';

export function useFilesTrash() {
  const queryClient = useQueryClient();
  const meta = { invalidates: [[...FILES.queryKey]] };

  const drop = async (files: FileItem[]) => {
    await queryClient.cancelQueries({ queryKey: [...FILES.queryKey, 'list'] });
    filesDrop(queryClient, { fileIds: files.map((file) => file.id) });
  };

  const restore = useMutation({
    mutationKey: FILES.editKey,
    mutationFn: (files: FileItem[]) => filesRestore({ fileIds: files.map((file) => file.id) }),
    meta,
    onMutate: drop,
    onSuccess: (_restored, files) => {
      toasty(m.files_restored({ count: files.length, name: files[0]?.name ?? '' }), '✅');
    },
    onError: (error) => toasty(filesRequestProblem({ error, failed: m.files_restore_failed() }), '⚠️'),
  });

  const trash = useMutation({
    mutationKey: FILES.editKey,
    mutationFn: (files: FileItem[]) => filesTrash({ fileIds: files.map((file) => file.id) }),
    meta,
    onMutate: drop,
    onSuccess: (_trashed, files) => {
      toasty(m.files_trashed({ count: files.length, name: files[0]?.name ?? '' }), '🗑️', {
        id: `files-trashed-${files.map((file) => file.id).join()}`,
        action: { label: m.files_undo(), onClick: () => restore.mutate(files) },
      });
    },
    onError: (error) => toasty(filesRequestProblem({ error, failed: m.files_trash_failed() }), '⚠️'),
  });

  return { trash, restore };
}
