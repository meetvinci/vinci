import { createFileRoute } from '@tanstack/react-router';
import { DataModelFieldDelete } from '@/components/data-model/data-model-field-delete';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/data-model/$tableKey/fields/$fieldKey/delete')({
  component: DataModelFieldDeleteRoute,
});

function DataModelFieldDeleteRoute() {
  const { tableKey, fieldKey } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/data-model/$tableKey',
    params: { tableKey },
    search: true,
  });

  return (
    <DataModelFieldDelete
      fieldKey={fieldKey}
      tableKey={tableKey}
      onOpenChange={handleOpenChange}
    />
  );
}
