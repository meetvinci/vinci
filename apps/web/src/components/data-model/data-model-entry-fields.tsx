import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useRef, useState } from 'react';
import { match } from 'ts-pattern';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelLinkItems, dataModelLinkTarget } from '@/services/data-model/data-model-link.utils';
import { dataModelRelationIsDeclared } from '@/services/data-model/data-model-relation.utils';
import { dataModelTitleOf } from '@/services/data-model/data-model-title.utils';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelCanEdit, dataModelEntryKey, dataModelFieldName, dataModelKind } from '@/services/data-model/data-model.utils';
import IconArrowUpRight from '~icons/lucide/arrow-up-right';
import { DataModelCell } from './data-model-cell';
import { DataModelEntryLink } from './data-model-entry-link';
import { DataModelIconKind } from './data-model-icon';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField, DataTable } from '@repo/contracts/universal';

interface DataModelEntryFieldsProps {
  table: DataTable
  tables: DataTable[]
  entry: DataEntry
  fields: DataField[]
  view: DataModelTypes.DataModelEntryView
  isNew: boolean
  isReadOnly: boolean
  failures?: DataModelTypes.DataModelEntryFailure[]
  onCommit: DataModelTypes.DataModelCommit
  onRetry?: (failure: DataModelTypes.DataModelEntryFailure) => void
}

export function DataModelEntryFields({ table, tables, entry, fields, view, isNew, isReadOnly, failures = [], onCommit, onRetry }: DataModelEntryFieldsProps) {
  const list = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const entryKey = isNew ? DATA_MODEL.draftKey : dataModelEntryKey({ table, entry });
  const canEdit = (field: DataField) => !isReadOnly && dataModelCanEdit(field, isNew);

  const finish = (field: DataField, step?: DataModelTypes.DataModelCellStep) => {
    const editable = fields.filter((candidate) => canEdit(candidate) && dataModelKind(candidate) !== 'boolean');
    const index = editable.indexOf(field);

    const next = match(step)
      .with('next', () => editable.at(index + 1))
      .with('previous', () => (index > 0 ? editable.at(index - 1) : undefined))
      .otherwise(() => undefined);

    setEditing(next?.field ?? null);

    if (next === undefined && step !== undefined) {
      requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-row="${field.field}"] button`)?.focus());
    }
  };

  return (
    <div className="flex min-w-0 flex-col" ref={list}>
      {fields.map((field) => {
        const kind = dataModelKind(field);
        const name = dataModelFieldName(field);
        const isEditing = editing === field.field;
        const failure = failures.find((candidate) => candidate.column === field.field);

        const cell = (
          <DataModelCell
            entry={entry}
            entryKey={entryKey}
            field={field}
            isActive={isEditing}
            isEditing={isEditing}
            isReadOnly={!canEdit(field)}
            layout="row"
            onCommit={onCommit}
            onDone={(step) => finish(field, step)}
            onEdit={() => setEditing(field.field)}
          />
        );

        return (
          <div className="flex min-w-0 items-start gap-1" key={field.field}>
            <div className="flex h-8 w-32 shrink-0 items-center gap-1.5 text-sm text-muted-foreground @3xl:w-40">
              <DataModelIconKind className="size-3.5 shrink-0" kind={kind} />
              <span className="truncate" title={name}>{name}</span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex min-w-0 items-center gap-1">
                <div className="min-w-0 flex-1" data-row={field.field}>{cell}</div>
                {kind === 'link' && !isNew ? (
                  <DataModelEntryFieldsOpen
                    entry={entry}
                    field={field}
                    tables={tables}
                    view={view}
                  />
                ) : null}
              </div>
              {failure ? (
                <div className="px-2 pb-1.5">
                  <DataProblem
                    error={failure.error}
                    failed={m.data_model_entry_save_failed({ field: name })}
                    variant="inline"
                  >
                    {onRetry ? (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => onRetry(failure)}
                      >{m.data_try_again()}</Button>
                    ) : null}
                  </DataProblem>
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface DataModelEntryFieldsOpenProps {
  field: DataField
  entry: DataEntry
  tables: DataTable[]
  view: DataModelTypes.DataModelEntryView
}

function DataModelEntryFieldsOpen({ field, entry, tables, view }: DataModelEntryFieldsOpenProps) {
  const target = dataModelLinkTarget({ field, tables });

  const linked = dataModelLinkItems({
    field,
    tables,
    value: entry[field.field],
  }).at(0);

  if (!target || !linked || dataModelRelationIsDeclared(target.table.table)) {
    return null;
  }

  const label = m.data_model_record_open({ name: dataModelTitleOf({
    table: target.table,
    tables,
    entry: linked.entry,
  }) });

  return (
    <Button
      aria-label={label}
      className="shrink-0"
      render={(
        <DataModelEntryLink
          entryKey={linked.key}
          tableKey={target.table.table}
          view={view}
        />
      )}
      size="icon-xs"
      title={label}
      variant="quiet"
    >
      <IconArrowUpRight />
    </Button>
  );
}
