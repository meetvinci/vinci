import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { match, P } from 'ts-pattern';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelLinkTable } from '@/services/data-model/data-model-link.utils';
import { dataModelTitleRead } from '@/services/data-model/data-model-title.utils';
import { dataModelEntryQuery, dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelEntryFields, dataModelPrimaryKey } from '@/services/data-model/data-model.utils';
import { dataRequestIsMissing } from '@/services/data-request/data-request.utils';
import { DataModelEntryBody } from './data-model-entry-body';
import { DataModelEntryHeader } from './data-model-entry-header';
import type * as DataModelTypes from '@/types/data-model.types';

interface DataModelEntryProps {
  tableKey: string
  entryKey: string
  view: DataModelTypes.DataModelEntryView
}

export function DataModelEntry({ tableKey, entryKey, view }: DataModelEntryProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const tables = schema.data?.tables ?? [];
  const table = dataModelLinkTable(tables, tableKey);
  const isDeclared = DATA_MODEL.declaredTables.some((key) => key === tableKey);
  const canRead = table !== undefined && !isDeclared && dataModelPrimaryKey(table) !== undefined;

  const fields = table ? dataModelTitleRead({
    table,
    tables,
    fields: dataModelEntryFields(table),
  }) : [];

  const entry = useQuery({ ...dataModelEntryQuery({
    tableKey,
    entryKey,
    fields,
  }),
  enabled: canRead });

  const error = schema.error ?? entry.error;
  const isMissing = (schema.isSuccess && !canRead) || dataRequestIsMissing(entry.error);

  return (
    <aside
      aria-label={m.data_model_record_label()}
      className={cn('flex min-h-0 min-w-0 flex-col bg-background', view === 'panel' ? 'w-full shrink-0 lg:w-md lg:border-l' : 'flex-1')}
    >
      <DataModelEntryHeader
        entry={entry.data}
        entryKey={entryKey}
        table={table}
        tableKey={tableKey}
        view={view}
      />
      {match({
        isMissing,
        table,
        entry: entry.data,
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
          <DataModelEntryBody
            entry={ready.entry}
            fields={fields}
            key={entryKey}
            table={ready.table}
            tables={tables}
            view={view}
          />
        ))
        .with({ error: P.nonNullable }, (failed) => (
          <DataProblem
            error={failed.error}
            failed={m.data_model_record_load_failed()}
            onRetry={() => {
              void schema.refetch();
              void entry.refetch();
            }}
          />
        ))
        .otherwise(() => (
          <div aria-busy="true" className="flex flex-col gap-3 p-3">
            <Skeleton className="h-7 w-56" />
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
