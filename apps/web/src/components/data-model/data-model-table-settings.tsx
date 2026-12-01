import { m } from '@repo/i18n/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@repo/ui/dialog';
import { Skeleton } from '@repo/ui/skeleton';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelSchemaQuery, dataModelTableUpdate } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelTableRenamed } from '@/services/data-model/data-model.utils';
import { DataModelTableForm } from './data-model-table-form';
import { DataModelTableTemplate } from './data-model-table-template';

interface DataModelTableSettingsProps {
  tableKey: string
  onOpenChange: (isOpen: boolean) => void
}

export function DataModelTableSettings({ tableKey, onOpenChange }: DataModelTableSettingsProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const table = schema.data?.tables.find((item) => item.table === tableKey);
  const [template, setTemplate] = useState<string | null>(null);

  const update = useMutation({
    mutationFn: dataModelTableUpdate,
    meta: { invalidates: [[...DATA_MODEL.schemaKey]] },
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open onOpenChange={(isOpen) => !update.isPending && onOpenChange(isOpen)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{m.data_model_table_settings()}</DialogTitle>
          <DialogDescription>{m.data_model_table_settings_hint()}</DialogDescription>
        </DialogHeader>
        {schema.isPending ? <Skeleton className="h-40 w-full" /> : null}
        {schema.isError ? (
          <DataProblem
            error={schema.error}
            failed={m.data_model_table_load_failed()}
            onRetry={() => void schema.refetch()}
          />
        ) : null}
        {schema.isSuccess && !table ? <p className="text-sm text-foreground">{m.data_model_table_missing()}</p> : null}
        {table ? (
          <DataModelTableForm
            isPending={update.isPending}
            problem={update.isError ? (
              <DataProblem
                error={update.error}
                failed={m.data_model_table_save_failed()}
                variant="inline"
              />
            ) : null}
            submitLabel={m.data_model_save()}
            table={table}
            onCancel={() => onOpenChange(false)}
            onSubmit={({ singular, plural, icon, note }) => update.mutate({
              tableKey,
              meta: {
                icon,
                note: note || null,
                display_template: (template ?? table.meta?.display_template ?? '').trim() || null,
                translations: dataModelTableRenamed({
                  translations: table.meta?.translations ?? null,
                  singular,
                  plural,
                }),
              },
            })}
          >
            <DataModelTableTemplate
              table={table}
              tables={schema.data?.tables ?? []}
              value={template ?? table.meta?.display_template ?? ''}
              onChange={setTemplate}
            />
          </DataModelTableForm>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
