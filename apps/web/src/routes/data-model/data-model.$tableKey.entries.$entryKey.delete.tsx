import { createFileRoute } from '@tanstack/react-router';
import { DataModelEntryDelete } from '@/components/data-model/data-model-entry-delete';
import { useDialogNavigation } from '@/hooks/use-dialog-navigation';

export const Route = createFileRoute('/_chat/data-model/$tableKey/entries/$entryKey/delete')({
  component: DataModelEntryDeleteRoute,
});

function DataModelEntryDeleteRoute() {
  const { tableKey, entryKey } = Route.useParams();

  const { handleOpenChange } = useDialogNavigation({
    to: '/data-model/$tableKey',
    params: { tableKey },
    search: true,
  });

  return (
    <DataModelEntryDelete
      entryKey={entryKey}
      tableKey={tableKey}
      onOpenChange={handleOpenChange}
    />
  );
}
