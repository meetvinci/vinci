import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { match, P } from 'ts-pattern';
import { useDataModelEntryState } from '@/hooks/use-data-model-entry-state';
import { dataModelEntryQuery, dataModelTableQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelIsMissing } from '@/services/data-model/data-model.utils';
import { DataModelProblem } from './data-model-problem';
import { DataModelRecordBody } from './data-model-record-body';
import { DataModelRecordHeader } from './data-model-record-header';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataSheetSearch } from '@repo/contracts/universal';

interface DataModelRecordProps {
  tableKey: string
  entryKey: string
  search: DataSheetSearch
  view: DataModelTypes.DataModelRecordView
}

export function DataModelRecord({ tableKey, entryKey, search, view }: DataModelRecordProps) {
  const entryId = /^[1-9]\d{0,14}$/u.test(entryKey) ? Number(entryKey) : DATA_MODEL.draftId;
  const table = useQuery(dataModelTableQuery({ tableKey }));
  const entry = useQuery({ ...dataModelEntryQuery({ entryId }), enabled: entryId !== DATA_MODEL.draftId });
  const { status, failures, dismiss } = useDataModelEntryState(entryId);
  const shown = entry.data?.table_key === tableKey ? entry.data : undefined;
  const error = table.error ?? entry.error;

  const isMissing = entryId === DATA_MODEL.draftId
    || dataModelIsMissing(error)
    || (entry.data !== undefined && !shown);

  return (
    <aside
      aria-label={shown?.name ?? table.data?.label ?? m.data_model_title()}
      className={cn('flex min-h-0 min-w-0 flex-col bg-background', view === 'panel' ? 'w-full shrink-0 lg:w-md lg:border-l' : 'flex-1')}
    >
      <DataModelRecordHeader
        entry={shown}
        failed={failures.length}
        search={search}
        status={status}
        table={table.data}
        tableKey={tableKey}
        view={view}
      />
      {match({
        isMissing,
        table: table.data,
        entry: shown,
        error,
      })
        .with({ isMissing: true }, () => (
          <div className="flex flex-col items-start gap-2 p-4">
            <p className="text-sm text-foreground">{m.data_model_record_missing()}</p>
            <Button
              render={(
                <Link
                  search
                  params={{ tableKey }}
                  to="/data-model/$tableKey"
                />
              )}
              size="sm"
              variant="outline"
            >{m.ui_close()}</Button>
          </div>
        ))
        .with({ table: P.nonNullable, entry: P.nonNullable }, (ready) => (
          <DataModelRecordBody
            entry={ready.entry}
            failures={failures}
            key={ready.entry.id}
            table={ready.table}
            view={view}
            onDismiss={dismiss}
          />
        ))
        .with({ error: P.nonNullable }, (failed) => (
          <DataModelProblem
            error={failed.error}
            failed={m.data_model_record_load_failed()}
            onRetry={() => {
              void table.refetch();
              void entry.refetch();
            }}
          />
        ))
        .otherwise(() => (
          <div aria-busy="true" className="flex flex-col gap-3 p-3">
            <Skeleton className="h-8 w-56" />
            {Array.from({ length: DATA_MODEL.skeletonRows }, (_, row) => (
              <div className="flex items-center gap-3" key={row}>
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-40" />
              </div>
            ))}
          </div>
        ))}
    </aside>
  );
}
