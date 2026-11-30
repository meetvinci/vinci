import { createFileRoute } from '@tanstack/react-router';
import { DataModelFieldForm } from '@/components/data-model/data-model-field-form';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/data-model/$tableKey/entries/$entryId/fields/$fieldKey/edit')({
  component: DataModelEntryFieldEditRoute,
});

function DataModelEntryFieldEditRoute() {
  const { tableKey, entryId, fieldKey } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/data-model/$tableKey/entries/$entryId',
    params: { tableKey, entryId },
    search: true,
  });

  return (
    <DataModelFieldForm
      fieldKey={fieldKey}
      tableKey={tableKey}
      onOpenChange={handleOpenChange}
    />
  );
}
