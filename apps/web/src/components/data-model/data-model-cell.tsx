import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { Popover, PopoverContent } from '@repo/ui/popover';
import { useRef } from 'react';
import { dataModelValueParse, dataModelValueText } from '@/services/data-model/data-model-value.utils';
import { dataModelFieldName, dataModelIsRelation, dataModelKind } from '@/services/data-model/data-model.utils';
import { DataModelCellInput } from './data-model-cell-input';
import { DataModelCellValue } from './data-model-cell-value';
import { DataModelChoicePicker } from './data-model-choice-picker';
import { DataModelRelationPicker } from './data-model-relation-picker';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField } from '@repo/contracts/universal';

interface DataModelCellProps {
  entry: DataEntry
  entryKey: string
  field: DataField
  isActive: boolean
  isEditing: boolean
  isReadOnly: boolean
  layout?: 'grid' | 'row'
  seed?: string
  onDone: (step?: DataModelTypes.DataModelCellStep) => void
  onCommit: DataModelTypes.DataModelCommit
  onEdit?: () => void
}

export function DataModelCell({ entry, entryKey, field, isActive, isEditing, isReadOnly, layout = 'grid', seed, onDone, onCommit, onEdit }: DataModelCellProps) {
  const anchor = useRef<HTMLDivElement>(null);
  const kind = dataModelKind(field);
  const isRelation = dataModelIsRelation(kind);
  const isPicked = kind === 'select' || kind === 'multi_select' || isRelation;
  const isTyped = isEditing && !isPicked && kind !== 'boolean';
  const initial = dataModelValueText({ field, value: entry[field.field] });
  const canOpen = onEdit !== undefined && !isEditing && !isReadOnly && kind !== 'boolean';
  const isLong = isTyped && (kind === 'long_text' || initial.includes('\n'));

  const commitText = (text: string) => {
    const value = dataModelValueParse({ field, text });

    if (value !== undefined && !(value === null && field.schema?.is_nullable === false)) {
      onCommit({ [field.field]: value });
    }
  };

  return (
    <div
      className={cn(
        'relative flex h-8 min-w-0 items-center overflow-hidden px-2 text-sm',
        layout === 'grid' && 'scroll-mt-10 scroll-mb-1 scroll-ml-72',
        isLong && 'overflow-visible',
        layout === 'grid' && (kind === 'integer' || kind === 'decimal') && 'justify-end tabular-nums',
        layout === 'grid' && isActive && 'ring-2 ring-ring ring-inset',
        layout === 'row' && 'rounded-md',
      )}
      data-active={isActive}
      data-column={field.field}
      data-entry={entryKey}
      ref={anchor}
    >
      {canOpen ? (
        <Button
          aria-label={m.data_model_record_edit({ field: dataModelFieldName(field) })}
          variant="cover"
          onClick={onEdit}
        />
      ) : null}
      {isTyped ? (
        <DataModelCellInput
          initial={initial}
          kind={kind}
          label={dataModelFieldName(field)}
          layout={layout}
          maxLength={field.type === 'string' ? field.schema?.max_length ?? undefined : undefined}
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
      {isEditing && isPicked ? (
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
            className={isRelation ? 'w-80 p-0' : 'w-72 p-0'}
            sideOffset={2}
          >
            {isRelation ? (
              <DataModelRelationPicker
                entry={entry}
                field={field}
                onCommit={onCommit}
                onDone={onDone}
              />
            ) : (
              <DataModelChoicePicker
                field={field}
                value={entry[field.field]}
                onCommit={onCommit}
                onDone={onDone}
              />
            )}
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
