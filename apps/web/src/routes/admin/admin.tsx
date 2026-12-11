import { env } from '@repo/env/client';
import { m } from '@repo/i18n/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { AdminLayout, AdminLayoutError } from '@/components/admin/admin-layout';
import { adminMeQuery } from '@/services/admin/admin.client';
import { seoHead } from '@/services/seo/seo.utils';

export const Route = createFileRoute('/admin')({
  ssr: false,
  head: () => seoHead({ title: m.admin_title({ name: env.VITE_APP_NAME }) }),
  beforeLoad: ({ context }) => ({ queryClient: context.adminQueryClient }),
  loader: ({ context }) => context.queryClient.ensureQueryData(adminMeQuery()),
  component: AdminRoute,
  errorComponent: AdminLayoutError,
});

function AdminRoute() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <AdminLayout>
        <Outlet />
      </AdminLayout>
    </QueryClientProvider>
  );
}
