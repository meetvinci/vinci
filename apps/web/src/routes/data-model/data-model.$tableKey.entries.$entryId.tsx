import { createFileRoute, Outlet } from '@tanstack/react-router';
import { DataModelRecord } from '@/components/data-model/data-model-record';

export const Route = createFileRoute('/_chat/data-model/$tableKey/entries/$entryId')({
  component: DataModelEntryRoute,
});

function DataModelEntryRoute() {
  const { tableKey, entryId } = Route.useParams();
  const search = Route.useSearch();

  return (
    <>
      <DataModelRecord
        entryKey={entryId}
        search={search}
        tableKey={tableKey}
        view="panel"
      />
      <Outlet />
    </>
  );
}
