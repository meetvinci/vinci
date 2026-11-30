import { createFileRoute } from '@tanstack/react-router';
import { DataModelFieldForm } from '@/components/data-model/data-model-field-form';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/data-model/$tableKey/entries/$entryId/full/fields/create')({
  component: DataModelEntryFullFieldCreateRoute,
});

function DataModelEntryFullFieldCreateRoute() {
  const { tableKey, entryId } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/data-model/$tableKey/entries/$entryId/full',
    params: { tableKey, entryId },
    search: true,
  });

  return (
    <DataModelFieldForm
      tableKey={tableKey}
      onOpenChange={handleOpenChange}
    />
  );
}
