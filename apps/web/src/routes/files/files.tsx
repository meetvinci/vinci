import { fileLibrarySearch } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { createFileRoute, notFound, Outlet } from '@tanstack/react-router';
import { FilesPage } from '@/components/files/files-page';
import { seoHead } from '@/services/seo/seo.utils';
import { teamQuery } from '@/services/team/team.client';

export const Route = createFileRoute('/_chat/library')({
  ssr: false,
  validateSearch: fileLibrarySearch,
  beforeLoad: async ({ context }) => {
    if (await context.queryClient.ensureQueryData(teamQuery()) === null) {
      throw notFound();
    }
  },
  head: () => seoHead({ title: m.files_title() }),
  loader: () => ({ breadcrumb: m.files_title() }),
  component: FilesRoute,
});

function FilesRoute() {
  return (
    <FilesPage>
      <Outlet />
    </FilesPage>
  );
}
