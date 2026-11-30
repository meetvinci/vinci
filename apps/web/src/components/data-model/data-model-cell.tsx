import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { Popover, PopoverContent } from '@repo/ui/popover';
import { useRef } from 'react';
import { match, P } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelValueParse, dataModelValueText } from '@/services/data-model/data-model.utils';
import { DataModelCellInput } from './data-model-cell-input';
import { DataModelCellValue } from './data-model-cell-value';
import { DataModelOptionPicker } from './data-model-option-picker';
import { DataModelRelationPicker } from './data-model-relation-picker';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField } from '@repo/contracts/universal';

interface DataModelCellProps {
  entry: DataEntry
  field: DataField | null
  isActive: boolean
  isEditing: boolean
  isReadOnly: boolean
  seed?: string
  onDone: (step?: DataModelTypes.DataModelCellStep) => void
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
  onEdit?: () => void
}

export function DataModelCell({ entry, field, isActive, isEditing, isReadOnly, seed, onDone, onCommit, onEdit }: DataModelCellProps) {
  const anchor = useRef<HTMLDivElement>(null);
  const kind = field?.kind ?? null;
  const layout = onEdit ? 'row' : 'grid';
  const isTyped = isEditing && !match(kind).with('select', 'multi_select', 'relation', 'boolean', () => true).otherwise(() => false);
  const canOpen = onEdit !== undefined && !isEditing && !isReadOnly && kind !== 'boolean';
  const initial = field ? dataModelValueText({ kind: field.kind, value: entry.values[field.field_key] }) : entry.name;
  const isLong = isTyped && kind === 'text' && initial.includes('\n');

  const commitText = (text: string) => {
    if (!field) {
      const name = text.trim();

      if (name !== '' && name !== entry.name) {
        onCommit({ patch: { name } });
      }

      return;
    }

    const value = dataModelValueParse({ kind: field.kind, text });

    if (value !== undefined && !(value === null && field.required)) {
      onCommit({ patch: { values: { [field.field_key]: value } } });
    }
  };

  return (
    <div
      className={cn(
        'relative flex h-8 min-w-0 items-center px-2 text-sm',
        isLong ? 'overflow-visible' : 'overflow-hidden',
        layout === 'grid' && 'scroll-mt-10 scroll-mb-1',
        layout === 'grid' && field && 'scroll-ml-72',
        layout === 'grid' && kind === 'number' && 'justify-end',
        kind === 'number' && 'tabular-nums',
        layout === 'row' && 'rounded-md',
        isActive && 'ring-2 ring-ring ring-inset',
      )}
      data-active={isActive}
      data-column={field?.field_key ?? DATA_MODEL.nameColumn}
      data-entry={entry.id}
      ref={anchor}
    >
      {canOpen ? (
        <Button
          aria-label={field?.label ?? m.data_model_name()}
          variant="cover"
          onClick={onEdit}
        />
      ) : null}
      {isTyped ? (
        <DataModelCellInput
          initial={initial}
          kind={kind}
          label={field?.label ?? m.data_model_name()}
          layout={layout}
          seed={seed}
          onCommit={commitText}
          onDone={onDone}
        />
      ) : (
        <span className={cn('flex min-w-0 items-center', layout === 'grid' ? 'contents' : 'relative flex-1', canOpen && 'pointer-events-none [&_a]:pointer-events-auto')}>
          <DataModelCellValue
            entry={entry}
            field={field}
            isReadOnly={isReadOnly}
            layout={layout}
            onCommit={onCommit}
          />
        </span>
      )}
      {isEditing && !isTyped ? (
        <Popover
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              onDone();
            }
          }}
        >
          <PopoverContent
            align="start"
            anchor={anchor}
            arrow={false}
            className="w-72 p-0"
            sideOffset={2}
          >
            {match(field)
              .with({ kind: 'relation' }, (relation) => (
                <DataModelRelationPicker
                  entry={entry}
                  field={relation}
                  onCommit={onCommit}
                  onDone={onDone}
                />
              ))
              .with({ kind: P.union('select', 'multi_select') }, (choice) => (
                <DataModelOptionPicker
                  field={choice}
                  value={entry.values[choice.field_key]}
                  onCommit={onCommit}
                  onDone={onDone}
                />
              ))
              .otherwise(() => null)}
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
