import { createFileRoute, Outlet, useMatch } from '@tanstack/react-router';
import { FilesHome } from '@/components/files/files-home';

export const Route = createFileRoute('/_chat/library/_home')({
  component: FilesHomeRoute,
});

function FilesHomeRoute() {
  const { group = 'kind' } = Route.useSearch();
  const isCovered = useMatch({ from: '/_chat/library/_home/$fileId', shouldThrow: false }) !== undefined;

  return (
    <FilesHome group={group} isCovered={isCovered}>
      <Outlet />
    </FilesHome>
  );
}
