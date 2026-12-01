import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { match } from 'ts-pattern';
import { FilesEntrySource } from '@/components/files/files-entry-source';
import { dataModelEntryQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelValueLinks } from '@/services/data-model/data-model.utils';
import IconArrowUpRight from '~icons/lucide/arrow-up-right';
import { DataModelCell } from './data-model-cell';
import { DataModelFieldLink } from './data-model-field-link';
import { DataModelIconKind } from './data-model-icon';
import { DataModelRecordLink } from './data-model-record-link';
import { DataModelRecordText } from './data-model-record-text';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelRecordFieldsProps {
  entry: DataEntry
  fields: DataField[]
  view: DataModelTypes.DataModelRecordView
  isReadOnly: boolean
  hasFieldLinks: boolean
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
  renderProblem?: (key: string, label: string) => ReactNode
}

export function DataModelRecordFields({ entry, fields, view, isReadOnly, hasFieldLinks, onCommit, renderProblem }: DataModelRecordFieldsProps) {
  const list = useRef<HTMLDivElement>(null);
  const closed = useRef<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const finish = (field: DataField, step?: DataModelTypes.DataModelCellStep) => {
    const index = fields.indexOf(field);

    const target = match(step)
      .with('next', () => fields.at(index + 1))
      .with('previous', () => (index > 0 ? fields.at(index - 1) : undefined))
      .otherwise(() => undefined) ?? field;

    closed.current = field.field_key;
    setEditing(null);

    setTimeout(() => {
      closed.current = null;
    }, DATA_MODEL.reopenDelayMs);

    requestAnimationFrame(() => {
      if (step === undefined && document.activeElement !== document.body) {
        return;
      }

      const cell = list.current?.querySelector<HTMLElement>(`[data-column="${target.field_key}"]`);

      (cell?.querySelector('button') ?? cell)?.focus();
    });
  };

  return (
    <div className="flex min-w-0 flex-col" ref={list}>
      {fields.map((field) => {
        const linkedId = match(field)
          .with({ kind: 'relation' }, () => dataModelValueLinks(entry.related[field.field_key]).at(0))
          .otherwise(() => undefined);

        const label = (
          <>
            <DataModelIconKind className="size-3.5 shrink-0" kind={field.kind} />
            <span className="truncate">{field.label}</span>
          </>
        );

        return (
          <div className="flex min-w-0 items-start gap-1" key={field.field_key}>
            <div className="flex h-8 w-32 shrink-0 items-center @3xl:w-40">
              {hasFieldLinks ? (
                <DataModelFieldLink
                  className="flex min-w-0 items-center gap-1.5 rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
                  fieldKey={field.field_key}
                  tableKey={field.table_key}
                  title={m.data_model_field_edit()}
                >
                  {label}
                </DataModelFieldLink>
              ) : <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">{label}</span>}
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex min-w-0 items-center gap-1">
                <div className="min-w-0 flex-1">
                  {field.kind === 'text' ? (
                    <DataModelRecordText
                      entry={entry}
                      field={field}
                      isReadOnly={isReadOnly}
                      onCommit={onCommit}
                    />
                  ) : (
                    <DataModelCell
                      entry={entry}
                      field={field}
                      isActive={editing === field.field_key}
                      isEditing={editing === field.field_key}
                      isReadOnly={isReadOnly}
                      onCommit={onCommit}
                      onDone={(step) => finish(field, step)}
                      onEdit={() => {
                        if (closed.current !== field.field_key) {
                          setEditing(field.field_key);
                        }
                      }}
                    />
                  )}
                </div>
                {entry.id === DATA_MODEL.draftId ? null : <FilesEntrySource entry={entry} field={field} />}
                {field.kind === 'relation' && linkedId !== undefined && entry.id !== DATA_MODEL.draftId ? (
                  <DataModelRecordFieldsOpen
                    entryId={linkedId}
                    tableKey={field.settings.target_table_key}
                    view={view}
                  />
                ) : null}
              </div>
              {renderProblem?.(field.field_key, field.label)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface DataModelRecordFieldsOpenProps {
  view: DataModelTypes.DataModelRecordView
  tableKey: string
  entryId: number
}

function DataModelRecordFieldsOpen({ view, tableKey, entryId }: DataModelRecordFieldsOpenProps) {
  const linked = useQuery(dataModelEntryQuery({ entryId }));
  const label = m.data_model_record_open({ name: linked.data?.name ?? m.data_model_entry_unknown() });

  return (
    <Button
      aria-label={label}
      className="shrink-0"
      render={(
        <DataModelRecordLink
          entryId={entryId}
          tableKey={tableKey}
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
