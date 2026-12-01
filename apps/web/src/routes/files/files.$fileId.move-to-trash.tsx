import { createFileRoute } from '@tanstack/react-router';
import { FilesTrashConfirm } from '@/components/files/files-trash-confirm';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/library/_home/$fileId/move-to-trash')({
  component: FilesViewerTrashRoute,
});

function FilesViewerTrashRoute() {
  const { fileId } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/library/$fileId',
    params: { fileId },
    search: true,
  });

  const { navigate: leave } = useDialogNavigation({ to: '/library', search: true });

  return (
    <FilesTrashConfirm
      fileIds={[fileId]}
      onOpenChange={handleOpenChange}
      onTrashed={leave}
    />
  );
}
