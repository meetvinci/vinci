import { m } from '@repo/i18n/client';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { DataModelSheetGrid } from './data-model-sheet-grid';
import { DataModelTableMissing } from './data-model-table-missing';
import type { DataSheetSearch } from '@repo/contracts/universal';

interface DataModelSheetProps {
  tableKey: string
  openKey: string | undefined
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
}

export function DataModelSheet({ tableKey, openKey, search, onSearch }: DataModelSheetProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const table = schema.data?.tables.find((item) => item.table === tableKey);

  if (schema.isPending) {
    return (
      <div aria-busy="true" className="flex min-h-0 flex-1 flex-col">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
          <Skeleton className="h-5 w-32" />
          <span className="flex-1" />
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-8 w-24" />
        </div>
        <div className="flex h-9 shrink-0 items-center gap-6 border-b px-3">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3.5 w-28" />
        </div>
        {Array.from({ length: DATA_MODEL.skeletonRows }, (_, row) => (
          <div className="flex h-8 shrink-0 items-center gap-6 border-b px-3" key={row}>
            <Skeleton className="h-3.5 w-48" />
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-20" />
          </div>
        ))}
      </div>
    );
  }

  if (schema.isError) {
    return (
      <DataProblem
        error={schema.error}
        failed={m.data_model_table_load_failed()}
        onRetry={() => void schema.refetch()}
      />
    );
  }

  if (!table || DATA_MODEL.declaredTables.some((key) => key === tableKey)) {
    return <DataModelTableMissing />;
  }

  return (
    <DataModelSheetGrid
      key={tableKey}
      openKey={openKey}
      search={search}
      table={table}
      tables={schema.data.tables}
      onSearch={onSearch}
    />
  );
}
