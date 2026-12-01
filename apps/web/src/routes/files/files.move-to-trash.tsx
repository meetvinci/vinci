import { fileSelectionSearch } from '@repo/contracts/universal';
import { createFileRoute } from '@tanstack/react-router';
import { FilesTrashConfirm } from '@/components/files/files-trash-confirm';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/library/_home/move-to-trash')({
  validateSearch: fileSelectionSearch,
  component: FilesTrashConfirmRoute,
});

function FilesTrashConfirmRoute() {
  const { files = [] } = Route.useSearch();
  const { handleOpenChange, navigate } = useDialogNavigation({ to: '/library', search: true });

  return (
    <FilesTrashConfirm
      fileIds={files}
      onOpenChange={handleOpenChange}
      onTrashed={navigate}
    />
  );
}
