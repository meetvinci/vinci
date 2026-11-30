import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { useState } from 'react';
import { useDataModelEntryEdit } from '@/hooks/use-data-model-entry-edit';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelFieldIsEmpty, dataModelRelationFields, dataModelRetryCommit } from '@/services/data-model/data-model.utils';
import IconArchive from '~icons/lucide/archive';
import IconChevronDown from '~icons/lucide/chevron-down';
import IconChevronRight from '~icons/lucide/chevron-right';
import IconPlus from '~icons/lucide/plus';
import { DataModelFieldLink } from './data-model-field-link';
import { DataModelRecordFailure } from './data-model-record-failure';
import { DataModelRecordFields } from './data-model-record-fields';
import { DataModelRecordLinks } from './data-model-record-links';
import { DataModelRecordName } from './data-model-record-name';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataTableDetail } from '@repo/contracts/universal';

interface DataModelRecordBodyProps {
  table: DataTableDetail
  entry: DataEntry
  view: DataModelTypes.DataModelRecordView
  failures: DataModelTypes.DataModelEntryFailure[]
  onDismiss: (id: number) => void
}

export function DataModelRecordBody({ table, entry, view, failures, onDismiss }: DataModelRecordBodyProps) {
  const edit = useDataModelEntryEdit(table.fields);
  const isReadOnly = entry.deleted_at !== null;
  const lists = dataModelRelationFields(table.fields).filter((field) => field.settings.many);
  const rows = table.fields.filter((field) => !(field.kind === 'relation' && field.settings.many));
  const [isUnfolded, setIsUnfolded] = useState(false);

  const empty = () => rows
    .filter((field) => !field.required && dataModelFieldIsEmpty({ entry, field }))
    .map((field) => field.field_key);

  const [folded, setFolded] = useState(empty);

  const hidden = rows.filter((field) => folded.includes(field.field_key));
  const commit = (change: DataModelTypes.DataModelEntryCommit) => edit(entry, change);

  const renderProblem = (key: string, label: string) => {
    const failure = failures.find((candidate) => candidate.keys.includes(key));

    return failure ? (
      <DataModelRecordFailure
        failure={failure}
        label={label}
        onDismiss={() => onDismiss(failure.id)}
        onRetry={() => commit(dataModelRetryCommit({ current: entry, failure }))}
      />
    ) : null;
  };

  return (
    <div className="@container min-h-0 flex-1 overflow-y-auto">
      <div className={cn('grid gap-x-10 gap-y-5 p-3 @3xl:p-6', lists.length > 0 ? 'max-w-6xl @3xl:grid-cols-2' : 'max-w-2xl')}>
        <div className="flex min-w-0 flex-col gap-1">
          {isReadOnly ? (
            <p className="mb-1 flex items-start gap-1.5 rounded-md border px-2 py-1.5 text-xs text-foreground">
              <IconArchive aria-hidden="true" className="mt-px size-3.5 shrink-0 text-muted-foreground" />
              {m.data_model_record_archived()}
            </p>
          ) : null}
          <DataModelRecordName
            entry={entry}
            isReadOnly={isReadOnly}
            onCommit={commit}
          />
          {renderProblem(DATA_MODEL.nameColumn, m.data_model_name())}
          <DataModelRecordFields
            hasFieldLinks
            entry={entry}
            fields={rows.filter((field) => !folded.includes(field.field_key))}
            isReadOnly={isReadOnly}
            renderProblem={renderProblem}
            view={view}
            onCommit={commit}
          />
          <div className="flex items-center gap-1">
            {hidden.length > 0 ? (
              <Button
                aria-expanded={isUnfolded}
                size="xs"
                variant="quiet"
                onClick={() => {
                  setFolded(isUnfolded ? empty() : folded);
                  setIsUnfolded(!isUnfolded);
                }}
              >
                {isUnfolded ? <IconChevronDown /> : <IconChevronRight />}
                {isUnfolded ? m.data_model_record_empty_hide() : m.data_model_record_empty_show({ count: hidden.length })}
              </Button>
            ) : null}
            <Button
              render={<DataModelFieldLink tableKey={table.table_key} />}
              size="xs"
              variant="quiet"
            >
              <IconPlus />
              {m.data_model_field_add()}
            </Button>
          </div>
          {isUnfolded ? (
            <DataModelRecordFields
              hasFieldLinks
              entry={entry}
              fields={hidden}
              isReadOnly={isReadOnly}
              renderProblem={renderProblem}
              view={view}
              onCommit={commit}
            />
          ) : null}
        </div>
        {lists.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-4">
            {lists.map((field) => (
              <DataModelRecordLinks
                entry={entry}
                field={field}
                isReadOnly={isReadOnly}
                key={field.field_key}
                view={view}
                onCommit={commit}
              >
                {renderProblem(field.field_key, field.label)}
              </DataModelRecordLinks>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
