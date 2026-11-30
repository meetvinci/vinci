import { DATA_KEY, dataSheetSearch } from '@repo/contracts/universal';
import { createFileRoute, Outlet, useMatchRoute, useNavigate } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import { DataModelSheet } from '@/components/data-model/data-model-sheet';
import { DataModelSplit } from '@/components/data-model/data-model-split';
import { DataModelTableMissing } from '@/components/data-model/data-model-table-missing';

export const Route = createFileRoute('/_chat/data-model/$tableKey')({
  validateSearch: dataSheetSearch,
  component: DataModelTableRoute,
});

function DataModelTableRoute() {
  const { tableKey } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const matchRoute = useMatchRoute();

  const view = match({
    isPage: matchRoute({ to: '/data-model/$tableKey/entries/$entryId/full', fuzzy: true }) !== false,
    isPanel: matchRoute({ to: '/data-model/$tableKey/entries/$entryId', fuzzy: true }) !== false,
  })
    .with({ isPage: true }, () => 'page' as const)
    .with({ isPanel: true }, () => 'panel' as const)
    .otherwise(() => 'sheet' as const);

  if (!DATA_KEY.test(tableKey)) {
    return <DataModelTableMissing />;
  }

  return (
    <DataModelSplit
      sheet={(
        <DataModelSheet
          search={search}
          tableKey={tableKey}
          onSearch={(next) => void navigate({
            to: '.',
            search: next,
            replace: true,
          })}
        />
      )}
      view={view}
    >
      <Outlet />
    </DataModelSplit>
  );
}
