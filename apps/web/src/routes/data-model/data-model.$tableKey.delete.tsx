import { createFileRoute } from '@tanstack/react-router';
import { DataModelTableDelete } from '@/components/data-model/data-model-table-delete';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/data-model/$tableKey/delete')({
  component: DataModelTableDeleteRoute,
});

function DataModelTableDeleteRoute() {
  const { tableKey } = Route.useParams();
  const navigate = Route.useNavigate();

  const { handleOpenChange } = useDialogNavigation({
    to: '/data-model/$tableKey',
    params: { tableKey },
    search: true,
  });

  return (
    <DataModelTableDelete
      tableKey={tableKey}
      onDeleted={() => navigate({ to: '/data-model', replace: true })}
      onOpenChange={handleOpenChange}
    />
  );
}
