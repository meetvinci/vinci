import { adminUserCreateSearch } from '@repo/contracts/universal';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { AdminUserCreate } from '@/components/admin/admin-user-create';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/admin/users/create')({
  validateSearch: adminUserCreateSearch,
  component: AdminUserCreateRoute,
});

function AdminUserCreateRoute() {
  const { email } = Route.useSearch();
  const navigate = useNavigate();
  const { handleOpenChange } = useDialogNavigation({ to: '/admin/users' });

  return (
    <AdminUserCreate
      email={email}
      onCreated={(user) => void navigate({
        to: '/admin/users/$userId',
        params: { userId: user.id },
        replace: true,
      })}
      onOpenChange={handleOpenChange}
    />
  );
}
