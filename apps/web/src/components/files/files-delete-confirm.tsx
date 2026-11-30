import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { useMutation } from '@tanstack/react-query';
import { DataModelProblem } from '@/components/data-model/data-model-problem';
import { useFilesLibrary } from '@/hooks/use-files-library';
import { filesRemove } from '@/services/files/files.client';
import { FILES } from '@/services/files/files.constants';

interface FilesDeleteConfirmProps {
  fileIds: string[]
  onOpenChange: (isOpen: boolean) => void
}

export function FilesDeleteConfirm({ fileIds, onOpenChange }: FilesDeleteConfirmProps) {
  const library = useFilesLibrary({ isTrashed: true });
  const files = library.files.filter((file) => fileIds.includes(file.id));

  const remove = useMutation({
    mutationKey: FILES.editKey,
    mutationFn: filesRemove,
    meta: { invalidates: [[...FILES.queryKey]] },
    onSuccess: () => onOpenChange(false),
  });

  return (
    <ConfirmationDialog
      canConfirm={files.length > 0}
      confirmLabel={m.files_delete()}
      details={remove.isError ? (
        <DataModelProblem
          error={remove.error}
          failed={m.files_delete_failed()}
          variant="inline"
        />
      ) : null}
      pending={remove.isPending}
      size="md"
      title={m.files_delete_title({ count: fileIds.length, name: files[0]?.name ?? '' })}
      variant="destructive"
      onConfirm={() => remove.mutate({ fileIds: files.map((file) => file.id) })}
      onOpenChange={onOpenChange}
    >
      {m.files_delete_description()}
    </ConfirmationDialog>
  );
}
