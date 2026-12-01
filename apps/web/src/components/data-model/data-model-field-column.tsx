import { m } from '@repo/i18n/client';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { useId } from 'react';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { DataModelFieldToggle } from './data-model-field-toggle';
import type * as DataModelTypes from '@/types/data-model.types';
import type { ReactNode } from 'react';

interface DataModelFieldColumnProps {
  kind: DataModelTypes.DataModelKind
  column: DataModelTypes.DataModelFieldColumn
  problemAt: (path: string) => ReactNode
  onChange: (column: DataModelTypes.DataModelFieldColumn) => void
}

export function DataModelFieldColumn({ kind, column, problemAt, onChange }: DataModelFieldColumnProps) {
  const id = useId();
  const hasDefault = kind === 'text' || kind === 'long_text' || kind === 'integer' || kind === 'decimal' || kind === 'date';
  const canBeUnique = kind !== 'boolean' && kind !== 'long_text' && kind !== 'multi_select';

  return (
    <>
      <DataModelFieldToggle
        hint={m.data_model_field_required_hint()}
        isChecked={column.isRequired}
        label={m.data_model_field_required()}
        onChange={(isRequired) => onChange({ ...column, isRequired })}
      />
      {problemAt('schema.is_nullable')}
      {canBeUnique ? (
        <>
          <DataModelFieldToggle
            hint={m.data_model_field_unique_hint()}
            isChecked={column.isUnique}
            label={m.data_model_field_unique()}
            onChange={(isUnique) => onChange({ ...column, isUnique })}
          />
          {problemAt('schema.is_unique')}
        </>
      ) : null}
      {kind === 'boolean' ? (
        <DataModelFieldToggle
          hint={m.data_model_field_default_checked_hint()}
          isChecked={column.defaultText === 'true'}
          label={m.data_model_field_default_checked()}
          onChange={(isChecked) => onChange({ ...column, defaultText: isChecked ? 'true' : '' })}
        />
      ) : null}
      {hasDefault ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-default`}>{m.data_model_field_default()}</Label>
          <Input
            autoComplete="off"
            id={`${id}-default`}
            inputMode={kind === 'integer' || kind === 'decimal' ? 'decimal' : undefined}
            maxLength={kind === 'text' ? column.maxLength : undefined}
            placeholder={m.data_model_field_default_placeholder()}
            type={kind === 'date' ? 'date' : 'text'}
            value={column.defaultText}
            onChange={(event) => onChange({ ...column, defaultText: event.target.value })}
          />
          {problemAt('schema.default_value')}
        </div>
      ) : null}
      {kind === 'text' || kind === 'select' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-length`}>{m.data_model_field_length()}</Label>
          <Input
            className="w-32"
            id={`${id}-length`}
            inputMode="numeric"
            max={DATA_MODEL.textLengthMax}
            min={1}
            type="number"
            value={column.maxLength}
            onChange={(event) => onChange({ ...column, maxLength: Number(event.target.value) })}
          />
          <p className="text-xs text-muted-foreground">{m.data_model_field_length_hint()}</p>
          {problemAt('schema.max_length')}
        </div>
      ) : null}
    </>
  );
}
