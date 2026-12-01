import { fileResultsSearch } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { createFileRoute, Outlet, useMatch } from '@tanstack/react-router';
import { FilesResults } from '@/components/files/files-results';
import { seoHead } from '@/services/seo/seo.utils';

export const Route = createFileRoute('/_chat/library/search')({
  validateSearch: fileResultsSearch,
  head: () => seoHead({ title: m.files_search_title() }),
  loader: () => ({ breadcrumb: m.files_search_title() }),
  component: FilesSearchRoute,
});

function FilesSearchRoute() {
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
  const isCovered = useMatch({ from: '/_chat/library/search/$fileId', shouldThrow: false }) !== undefined;

  return (
    <FilesResults
      isCovered={isCovered}
      params={params}
      onBack={() => void navigate({ to: '/library', search: ({ group }) => ({ group }) })}
      onChange={(change) => void navigate({
        to: '/library/search',
        search: (previous) => ({ ...previous, ...change }),
        replace: true,
      })}
    >
      <Outlet />
    </FilesResults>
  );
}
