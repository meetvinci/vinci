import { DATA_KEY, dataSheetSearch } from '@repo/contracts/universal';
import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router';
import { DataModelSheet } from '@/components/data-model/data-model-sheet';
import { DataModelTableMissing } from '@/components/data-model/data-model-table-missing';

export const Route = createFileRoute('/_chat/data-model/$tableKey')({
  validateSearch: dataSheetSearch,
  component: DataModelTableRoute,
});

function DataModelTableRoute() {
  const { tableKey } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();

  if (!DATA_KEY.test(tableKey)) {
    return <DataModelTableMissing />;
  }

  return (
    <>
      <DataModelSheet
        search={search}
        tableKey={tableKey}
        onSearch={(next) => void navigate({
          to: '.',
          search: next,
          replace: true,
        })}
      />
      <Outlet />
    </>
  );
}
