import { m } from '@repo/i18n/client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { dataModelTableCreate, dataModelTablesQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelKey } from '@/services/data-model/data-model.utils';
import { DataModelProblem } from './data-model-problem';
import { DataModelTableForm } from './data-model-table-form';

interface DataModelTableCreateProps {
  onCreated: (tableKey: string) => void
}

export function DataModelTableCreate({ onCreated }: DataModelTableCreateProps) {
  const tables = useQuery(dataModelTablesQuery());

  const create = useMutation({
    mutationFn: dataModelTableCreate,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onSuccess: (table) => onCreated(table.table_key),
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
            <DataModelProblem
              error={create.error}
              failed={m.data_model_table_create_failed()}
              variant="inline"
            />
          ) : null}
          submitLabel={m.data_model_table_create()}
          onSubmit={(input) => create.mutate({
            ...input,
            table_key: dataModelKey({
              label: input.label,
              taken: [...DATA_MODEL.reservedKeys, ...(tables.data?.map((table) => table.table_key) ?? [])],
              fallback: 'table',
            }),
          })}
        />
        <p className="text-xs text-muted-foreground">{m.data_model_table_new_note()}</p>
      </div>
    </div>
  );
}
