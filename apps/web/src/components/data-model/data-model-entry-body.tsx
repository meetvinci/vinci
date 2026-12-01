import { m } from '@repo/i18n/client';
import { useDataModelEntryEdit } from '@/hooks/use-data-model-entry-edit';
import { dataModelTitleOf } from '@/services/data-model/data-model-title.utils';
import { dataModelEntryFields, dataModelIsArchived, dataModelKind } from '@/services/data-model/data-model.utils';
import IconArchive from '~icons/lucide/archive';
import { DataModelEntryFields } from './data-model-entry-fields';
import { DataModelEntryLinks } from './data-model-entry-links';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataTable } from '@repo/contracts/universal';

interface DataModelEntryBodyProps {
  table: DataTable
  tables: DataTable[]
  entry: DataEntry
  fields: string[]
  view: DataModelTypes.DataModelEntryView
}

export function DataModelEntryBody({ table, tables, entry, fields, view }: DataModelEntryBodyProps) {
  const { failures, edit, retry } = useDataModelEntryEdit(table, fields);
  const shown = dataModelEntryFields(table);
  const isList = (kind: DataModelTypes.DataModelKind) => kind === 'list' || kind === 'many';
  const rows = shown.filter((field) => !isList(dataModelKind(field)));
  const lists = shown.filter((field) => isList(dataModelKind(field)));
  const isReadOnly = dataModelIsArchived({ table, entry });
  const commit: DataModelTypes.DataModelCommit = (data, preview) => edit(entry, data, preview);

  return (
    <div className="@container min-h-0 flex-1 overflow-y-auto">
      <div className="grid max-w-6xl gap-x-10 gap-y-6 p-3 @3xl:grid-cols-2 @3xl:p-6">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate px-2 pb-1 text-lg font-semibold text-foreground">{dataModelTitleOf({
            table,
            tables,
            entry,
          })}</h2>
          {isReadOnly ? (
            <p className="mb-1 flex items-start gap-1.5 rounded-md border px-2 py-1.5 text-xs text-foreground">
              <IconArchive aria-hidden="true" className="mt-px size-3.5 shrink-0 text-muted-foreground" />
              {m.data_model_record_archived()}
            </p>
          ) : null}
          <DataModelEntryFields
            entry={entry}
            failures={failures}
            fields={rows}
            isNew={false}
            isReadOnly={isReadOnly}
            table={table}
            tables={tables}
            view={view}
            onCommit={commit}
            onRetry={(failure) => retry(entry, failure)}
          />
        </div>
        {lists.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-5">
            {lists.map((field) => (
              <DataModelEntryLinks
                entry={entry}
                failure={failures.find((failure) => failure.column === field.field)}
                field={field}
                fields={fields}
                isReadOnly={isReadOnly}
                key={field.field}
                table={table}
                tables={tables}
                view={view}
                onCommit={commit}
                onRetry={(failure) => retry(entry, failure)}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
