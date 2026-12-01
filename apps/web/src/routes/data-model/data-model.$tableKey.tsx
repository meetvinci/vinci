import { DATA_TABLE_KEY, dataSheetSearch } from '@repo/contracts/universal';
import { createFileRoute, Outlet, useMatchRoute, useNavigate } from '@tanstack/react-router';
import { match, P } from 'ts-pattern';
import { DataModelTable } from '@/components/data-model/data-model-table';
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
  const page = matchRoute({ to: '/data-model/$tableKey/entries/$entryKey/full' });
  const panel = matchRoute({ to: '/data-model/$tableKey/entries/$entryKey' });
  const opened = page === false ? panel : page;

  if (!DATA_TABLE_KEY.test(tableKey)) {
    return <DataModelTableMissing />;
  }

  return (
    <DataModelTable
      openKey={opened === false ? undefined : opened.entryKey}
      search={search}
      tableKey={tableKey}
      view={match({ page, panel })
        .with({ page: P.not(false) }, () => 'page' as const)
        .with({ panel: P.not(false) }, () => 'panel' as const)
        .otherwise(() => 'sheet' as const)}
      onSearch={(next) => void navigate({
        to: '.',
        search: next,
        replace: true,
      })}
    >
      <Outlet />
    </DataModelTable>
  );
}
