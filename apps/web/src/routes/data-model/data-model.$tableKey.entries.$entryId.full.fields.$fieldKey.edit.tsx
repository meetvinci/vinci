import { createFileRoute } from '@tanstack/react-router';
import { DataModelFieldForm } from '@/components/data-model/data-model-field-form';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/data-model/$tableKey/entries/$entryId/full/fields/$fieldKey/edit')({
  component: DataModelEntryFullFieldEditRoute,
});

function DataModelEntryFullFieldEditRoute() {
  const { tableKey, entryId, fieldKey } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/data-model/$tableKey/entries/$entryId/full',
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
