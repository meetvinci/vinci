import { createFileRoute } from '@tanstack/react-router';
import { FilesTrashConfirm } from '@/components/files/files-trash-confirm';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/library/search/$fileId/move-to-trash')({
  component: FilesSearchTrashRoute,
});

function FilesSearchTrashRoute() {
  const { fileId } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/library/search/$fileId',
    params: { fileId },
    search: true,
  });

  const { navigate: leave } = useDialogNavigation({ to: '/library/search', search: true });

  return (
    <FilesTrashConfirm
      fileIds={[fileId]}
      onOpenChange={handleOpenChange}
      onTrashed={leave}
    />
  );
}
