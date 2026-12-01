import { fileViewerSearch } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { createFileRoute, Outlet, useMatchRoute } from '@tanstack/react-router';
import { FilesViewer } from '@/components/files/files-viewer';
import { useFilesResults } from '@/hooks/use-files-results';
import { useFilesSearch } from '@/hooks/use-files-search';
import { useFilesTrash } from '@/hooks/use-files-trash';
import { filesSearchSteps } from '@/services/files-search/files-search.utils';

export const Route = createFileRoute('/_chat/library/search/$fileId')({
  validateSearch: fileViewerSearch,
  component: FilesSearchViewerRoute,
});

function FilesSearchViewerRoute() {
  const { fileId } = Route.useParams();
  const { passage, ...params } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { results } = useFilesResults(params);
  const { search } = useFilesSearch();
  const { trash } = useFilesTrash();
  const isDetails = useMatchRoute()({ to: '/library/search/$fileId/details' }) !== false;

  const steps = filesSearchSteps({
    results,
    fileId,
    passageId: passage,
  });

  const leave = () => void navigate({ to: '/library/search', search: true });

  return (
    <FilesViewer
      back={m.files_results()}
      fileId={fileId}
      hasNext={steps.next !== undefined}
      hasPrevious={steps.previous !== undefined}
      hits={results.find(({ file }) => file.id === fileId)?.hits}
      isDetails={isDetails}
      passageId={passage}
      position={steps.position === -1 ? null : m.files_position({ position: steps.position + 1, total: steps.total })}
      steps="matches"
      onBack={leave}
      onDetails={() => void navigate({
        to: isDetails ? '/library/search/$fileId' : '/library/search/$fileId/details',
        params: { fileId },
        search: true,
      })}
      onPassage={(passageId) => void navigate({
        to: '/library/search/$fileId',
        params: { fileId },
        search: (previous) => ({ ...previous, passage: passageId }),
        replace: true,
      })}
      onSearch={search}
      onStep={(direction) => {
        const target = direction === 1 ? steps.next : steps.previous;

        if (target) {
          void navigate({
            to: isDetails ? '/library/search/$fileId/details' : '/library/search/$fileId',
            params: { fileId: target.fileId },
            search: (previous) => ({ ...previous, passage: target.passageId }),
            replace: true,
          });
        }
      }}
      onTrash={(file) => {
        if (file.entries.length > 0) {
          void navigate({
            to: '/library/search/$fileId/move-to-trash',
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
