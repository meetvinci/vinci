import { createFileRoute } from '@tanstack/react-router';
import { DataModelEntry } from '@/components/data-model/data-model-entry';

export const Route = createFileRoute('/_chat/data-model/$tableKey/entries/$entryKey')({
  component: DataModelEntryRoute,
});

function DataModelEntryRoute() {
  const { tableKey, entryKey } = Route.useParams();

  return (
    <DataModelEntry
      entryKey={entryKey}
      tableKey={tableKey}
      view="panel"
    />
  );
}
