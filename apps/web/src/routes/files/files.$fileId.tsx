import { fileViewerSearch } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { createFileRoute, Outlet, useMatchRoute } from '@tanstack/react-router';
import { FilesViewer } from '@/components/files/files-viewer';
import { useFilesLibrary } from '@/hooks/use-files-library';
import { useFilesSearch } from '@/hooks/use-files-search';
import { useFilesTrash } from '@/hooks/use-files-trash';
import { filesGroups, filesSteps } from '@/services/files/files.utils';

export const Route = createFileRoute('/_chat/library/_home/$fileId')({
  validateSearch: fileViewerSearch,
  component: FilesViewerRoute,
});

function FilesViewerRoute() {
  const { fileId } = Route.useParams();
  const { passage, group = 'kind' } = Route.useSearch();
  const navigate = Route.useNavigate();
  const library = useFilesLibrary({ isTrashed: false });
  const { search } = useFilesSearch();
  const { trash } = useFilesTrash();
  const isDetails = useMatchRoute()({ to: '/library/$fileId/details' }) !== false;
  const files = filesGroups({ files: library.files, group }).flatMap((section) => section.files);
  const steps = filesSteps({ files, fileId });

  const leave = () => void navigate({ to: '/library', search: true });

  return (
    <FilesViewer
      back={m.files_title()}
      fileId={fileId}
      hasNext={steps.next !== undefined}
      hasPrevious={steps.previous !== undefined}
      isDetails={isDetails}
      passageId={passage}
      position={steps.position === -1 ? null : m.files_position({ position: steps.position + 1, total: files.length })}
      onBack={leave}
      onDetails={() => void navigate({
        to: isDetails ? '/library/$fileId' : '/library/$fileId/details',
        params: { fileId },
        search: true,
      })}
      onPassage={(passageId) => void navigate({
        to: '/library/$fileId',
        params: { fileId },
        search: (previous) => ({ ...previous, passage: passageId }),
        replace: true,
      })}
      onSearch={search}
      onStep={(direction) => {
        const target = direction === 1 ? steps.next : steps.previous;

        if (target) {
          void navigate({
            to: isDetails ? '/library/$fileId/details' : '/library/$fileId',
            params: { fileId: target.id },
            search: (previous) => ({ ...previous, passage: undefined }),
            replace: true,
          });
        }
      }}
      onTrash={(file) => {
        if (file.entries.length > 0) {
          void navigate({
            to: '/library/$fileId/move-to-trash',
            params: { fileId },
            search: true,
          });
          return;
        }

        trash.mutate([file]);
        leave();
      }}
    >
      <Outlet />
    </FilesViewer>
  );
}
