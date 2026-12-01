import { cn } from '@repo/ui/cn';
import { Popover, PopoverContent } from '@repo/ui/popover';
import { useRef } from 'react';
import { dataModelValueParse, dataModelValueText } from '@/services/data-model/data-model-value.utils';
import { dataModelFieldName, dataModelKind } from '@/services/data-model/data-model.utils';
import { DataModelCellInput } from './data-model-cell-input';
import { DataModelCellValue } from './data-model-cell-value';
import { DataModelChoicePicker } from './data-model-choice-picker';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField } from '@repo/contracts/universal';

interface DataModelCellProps {
  entry: DataEntry
  entryKey: string
  field: DataField
  isActive: boolean
  isEditing: boolean
  isReadOnly: boolean
  seed?: string
  onDone: (step?: DataModelTypes.DataModelCellStep) => void
  onCommit: (data: DataModelTypes.DataModelEntryData) => void
}

export function DataModelCell({ entry, entryKey, field, isActive, isEditing, isReadOnly, seed, onDone, onCommit }: DataModelCellProps) {
  const anchor = useRef<HTMLDivElement>(null);
  const kind = dataModelKind(field);
  const isPicked = kind === 'select' || kind === 'multi_select';
  const isTyped = isEditing && !isPicked && kind !== 'boolean';
  const initial = dataModelValueText({ field, value: entry[field.field] });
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
        'relative flex h-8 min-w-0 items-center overflow-hidden px-2 text-sm scroll-mt-10 scroll-mb-1 scroll-ml-72',
        isLong && 'overflow-visible',
        (kind === 'integer' || kind === 'decimal') && 'justify-end tabular-nums',
        isActive && 'ring-2 ring-ring ring-inset',
      )}
      data-active={isActive}
      data-column={field.field}
      data-entry={entryKey}
      ref={anchor}
    >
      {isTyped ? (
        <DataModelCellInput
          initial={initial}
          kind={kind}
          label={dataModelFieldName(field)}
          layout="grid"
          maxLength={field.type === 'string' ? field.schema?.max_length ?? undefined : undefined}
          seed={seed}
          onCommit={commitText}
          onDone={onDone}
        />
      ) : (
        <span className="contents">
          <DataModelCellValue
            entry={entry}
            field={field}
            isReadOnly={isReadOnly}
            layout="grid"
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
            className="w-72 p-0"
            sideOffset={2}
          >
            <DataModelChoicePicker
              field={field}
              value={entry[field.field]}
              onCommit={onCommit}
              onDone={onDone}
            />
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}
