import { fileSelectionSearch } from '@repo/contracts/universal';
import { createFileRoute } from '@tanstack/react-router';
import { FilesDeleteConfirm } from '@/components/files/files-delete-confirm';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/library/trash/delete')({
  validateSearch: fileSelectionSearch,
  component: FilesDeleteRoute,
});

function FilesDeleteRoute() {
  const { files = [] } = Route.useSearch();
  const { handleOpenChange } = useDialogNavigation({ to: '/library/trash' });

  return <FilesDeleteConfirm fileIds={files} onOpenChange={handleOpenChange} />;
}
