import { m } from '@repo/i18n/client';
import { getLocale } from '@repo/i18n/runtime';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelSchemaQuery, dataModelTableCreate } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelKey } from '@/services/data-model/data-model.utils';
import { DataModelTableForm } from './data-model-table-form';
import { DataModelTableOptions } from './data-model-table-options';
import type * as DataModelTypes from '@/types/data-model.types';

interface DataModelTableCreateProps {
  onCreated: (tableKey: string) => void
}

export function DataModelTableCreate({ onCreated }: DataModelTableCreateProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const [options, setOptions] = useState<DataModelTypes.DataModelTableOptions>({ primaryKey: 'integer', optional: [] });

  const create = useMutation({
    mutationFn: dataModelTableCreate,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onSuccess: (table) => onCreated(table.table),
  });

  const submit = ({ singular, plural, icon, note }: DataModelTypes.DataModelTableFormInput) => create.mutate({
    table: dataModelKey({
      label: plural,
      taken: [...DATA_MODEL.declaredTables, ...(schema.data?.tables.map((table) => table.table) ?? [])],
      fallback: 'table',
      max: DATA_MODEL.tableKeyMax,
    }),
    primary_key: { field: 'id', type: options.primaryKey },
    meta: { icon, note: note || null, translations: [{ language: getLocale(), singular, plural }] },
    fields: [{
      field: 'name',
      type: 'string',
      meta: { interface: 'input', translations: [{ language: getLocale(), translation: m.data_model_name() }] },
    }],
    optional_fields: Object.fromEntries(options.optional.map((field) => [field, field === 'archive' ? 'archived' : field])),
  });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex max-w-2xl flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">{m.data_model_table_new()}</h1>
          <p className="text-sm text-muted-foreground">{m.data_model_table_new_hint()}</p>
        </div>
        <DataModelTableForm
          isPending={create.isPending}
          problem={create.isError ? (
            <DataProblem
              error={create.error}
              failed={m.data_model_table_create_failed()}
              variant="inline"
            />
          ) : null}
          submitLabel={m.data_model_table_create()}
          onSubmit={submit}
        >
          <DataModelTableOptions
            isDisabled={create.isPending}
            options={options}
            onChange={setOptions}
          />
        </DataModelTableForm>
        <p className="text-xs text-muted-foreground">{m.data_model_table_new_note()}</p>
      </div>
    </div>
  );
}
