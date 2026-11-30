import { m } from '@repo/i18n/client';
import { createFileRoute, notFound, Outlet } from '@tanstack/react-router';
import { DataModelPage } from '@/components/data-model/data-model-page';
import { seoHead } from '@/services/seo/seo.utils';
import { teamQuery } from '@/services/team/team.client';

export const Route = createFileRoute('/_chat/data-model')({
  ssr: false,
  beforeLoad: async ({ context }) => {
    if (await context.queryClient.ensureQueryData(teamQuery()) === null) {
      throw notFound();
    }
  },
  head: () => seoHead({ title: m.data_model_title() }),
  loader: () => ({ breadcrumb: m.data_model_title() }),
  component: DataModelRoute,
});

function DataModelRoute() {
  return (
    <DataModelPage>
      <Outlet />
    </DataModelPage>
  );
}
