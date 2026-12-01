import { m } from '@repo/i18n/client';
import { cn } from '@repo/ui/cn';
import { Label } from '@repo/ui/label';
import { match } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { DataModelFieldToggle } from './data-model-field-toggle';
import type * as DataModelTypes from '@/types/data-model.types';

interface DataModelTableOptionsProps {
  options: DataModelTypes.DataModelTableOptions
  isDisabled: boolean
  onChange: (options: DataModelTypes.DataModelTableOptions) => void
}

export function DataModelTableOptions({ options, isDisabled, onChange }: DataModelTableOptionsProps) {
  const keyLabel = (key: DataModelTypes.DataModelPrimaryKey) => match(key)
    .with('integer', () => ({ label: m.data_model_key_integer(), hint: m.data_model_key_integer_hint() }))
    .with('bigInteger', () => ({ label: m.data_model_key_big_integer(), hint: m.data_model_key_big_integer_hint() }))
    .with('uuid', () => ({ label: m.data_model_key_uuid(), hint: m.data_model_key_uuid_hint() }))
    .with('string', () => ({ label: m.data_model_key_string(), hint: m.data_model_key_string_hint() }))
    .exhaustive();

  const optionalLabel = (field: DataModelTypes.DataModelOptionalField) => match(field)
    .with('archive', () => ({ label: m.data_model_optional_archive(), hint: m.data_model_optional_archive_hint() }))
    .with('sort', () => ({ label: m.data_model_optional_sort(), hint: m.data_model_optional_sort_hint() }))
    .with('date_created', () => ({ label: m.data_model_optional_date_created(), hint: m.data_model_optional_date_created_hint() }))
    .with('date_updated', () => ({ label: m.data_model_optional_date_updated(), hint: m.data_model_optional_date_updated_hint() }))
    .with('user_created', () => ({ label: m.data_model_optional_user_created(), hint: m.data_model_optional_user_created_hint() }))
    .with('user_updated', () => ({ label: m.data_model_optional_user_updated(), hint: m.data_model_optional_user_updated_hint() }))
    .exhaustive();

  return (
    <fieldset className="flex flex-col gap-4" disabled={isDisabled}>
      <div className="flex flex-col gap-1.5">
        <Label>{m.data_model_key()}</Label>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {DATA_MODEL.primaryKeys.map((key) => (
            <button
              aria-pressed={options.primaryKey === key}
              className={cn(
                'flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
                options.primaryKey === key ? 'border-foreground bg-muted' : 'hover:bg-muted',
              )}
              key={key}
              type="button"
              onClick={() => onChange({ ...options, primaryKey: key })}
            >
              <span className="text-sm font-medium text-foreground">{keyLabel(key).label}</span>
              <span className="text-xs text-muted-foreground">{keyLabel(key).hint}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <Label>{m.data_model_optional()}</Label>
        {DATA_MODEL.optionalFields.map((field) => (
          <DataModelFieldToggle
            hint={optionalLabel(field).hint}
            isChecked={options.optional.includes(field)}
            key={field}
            label={optionalLabel(field).label}
            onChange={(isChecked) => onChange({
              ...options,
              optional: isChecked ? [...options.optional, field] : options.optional.filter((item) => item !== field),
            })}
          />
        ))}
      </div>
    </fieldset>
  );
}
