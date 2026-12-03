import { m } from '@repo/i18n/client';
import { getLocale } from '@repo/i18n/runtime';
import { Button } from '@repo/ui/button';
import { ButtonLoading } from '@repo/ui/button-loading';
import { useState } from 'react';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelCanEdit, dataModelColumns, dataModelFieldName, dataModelIsRequired, dataModelKind, dataModelValueIsEmpty } from '@/services/data-model/data-model.utils';
import { DataModelEntryFields } from './data-model-entry-fields';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataTable } from '@repo/contracts/universal';

interface DataModelEntryCreateProps {
  target: DataModelTypes.DataModelRelationTarget
  tables: DataTable[]
  view: DataModelTypes.DataModelEntryView
  isPending: boolean
  error: Error | null
  onSubmit: (data: DataModelTypes.DataModelEntryData) => void
  onCancel: () => void
}

export function DataModelEntryCreate({ target, tables, view, isPending, error, onSubmit, onCancel }: DataModelEntryCreateProps) {
  const [values, setValues] = useState<DataModelTypes.DataModelEntryData>({});
  const [shown, setShown] = useState<DataModelTypes.DataModelEntryData>({});

  const editable = dataModelColumns(target.table).filter((field) => {
    const kind = dataModelKind(field);

    return dataModelCanEdit(field, true) && kind !== 'list' && kind !== 'many' && field.field !== target.linkField;
  });

  const named = editable.find((field) => dataModelKind(field) === 'text');
  const required = editable.filter(dataModelIsRequired);
  const fields = editable.filter((field) => field === named || required.includes(field));
  const asked = fields.length > 0 ? fields : editable.slice(0, 1);
  const missing = required.filter((field) => dataModelKind(field) !== 'boolean' && dataModelValueIsEmpty(values[field.field]));
  const unchecked = Object.fromEntries(required.filter((field) => dataModelKind(field) === 'boolean').map((field) => [field.field, false]));

  return (
    <form
      className="mt-1 flex flex-col gap-1.5 rounded-md border p-2"
      onSubmit={(event) => {
        event.preventDefault();

        if (missing.length === 0) {
          onSubmit({ ...unchecked, ...values });
        }
      }}
    >
      <DataModelEntryFields
        isNew
        entry={{ ...values, ...shown }}
        fields={asked}
        isReadOnly={isPending}
        table={target.table}
        tables={tables}
        view={view}
        onCommit={(data, preview) => {
          setValues((current) => ({ ...current, ...data }));
          setShown((current) => ({ ...Object.fromEntries(Object.entries(current).filter(([key]) => !(key in data))), ...preview }));
        }}
      />
      {error ? (
        <DataProblem
          error={error}
          failed={m.data_model_entry_create_failed()}
          variant="inline"
        />
      ) : null}
      <div className="flex items-center gap-1.5">
        <span className="min-w-0 flex-1 text-xs text-foreground">
          {missing.length > 0 ? m.data_model_draft_missing({ fields: new Intl.ListFormat(getLocale(), { type: 'conjunction' }).format(missing.map(dataModelFieldName)) }) : null}
        </span>
        <Button
          disabled={isPending}
          size="xs"
          variant="quiet"
          onClick={onCancel}
        >{m.ui_cancel()}</Button>
        <ButtonLoading
          disabled={missing.length > 0 || Object.keys(values).length === 0}
          loading={isPending}
          size="xs"
          type="submit"
        >{m.data_model_record_create_submit()}</ButtonLoading>
      </div>
    </form>
  );
}
