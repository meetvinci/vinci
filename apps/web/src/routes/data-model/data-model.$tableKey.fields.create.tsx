import { createFileRoute } from '@tanstack/react-router';
import { DataModelFieldForm } from '@/components/data-model/data-model-field-form';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/data-model/$tableKey/fields/create')({
  component: DataModelFieldCreateRoute,
});

function DataModelFieldCreateRoute() {
  const { tableKey } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/data-model/$tableKey',
    params: { tableKey },
    search: true,
  });

  return <DataModelFieldForm tableKey={tableKey} onOpenChange={handleOpenChange} />;
}
