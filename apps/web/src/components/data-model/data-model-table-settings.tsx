import { m } from '@repo/i18n/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@repo/ui/dialog';
import { Skeleton } from '@repo/ui/skeleton';
import { useMutation, useQuery } from '@tanstack/react-query';
import { dataModelTableQuery, dataModelTableUpdate } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { DataModelProblem } from './data-model-problem';
import { DataModelTableForm } from './data-model-table-form';

interface DataModelTableSettingsProps {
  tableKey: string
  onOpenChange: (isOpen: boolean) => void
}

export function DataModelTableSettings({ tableKey, onOpenChange }: DataModelTableSettingsProps) {
  const table = useQuery(dataModelTableQuery({ tableKey }));

  const update = useMutation({
    mutationFn: dataModelTableUpdate,
    meta: { invalidates: [[...DATA_MODEL.queryKey, 'tables'], [...DATA_MODEL.queryKey, 'schema']] },
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open onOpenChange={(isOpen) => !update.isPending && onOpenChange(isOpen)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{m.data_model_table_settings()}</DialogTitle>
          <DialogDescription>{m.data_model_table_settings_hint()}</DialogDescription>
        </DialogHeader>
        {table.isPending ? <Skeleton className="h-40 w-full" /> : null}
        {table.isError ? (
          <DataModelProblem
            error={table.error}
            failed={m.data_model_table_load_failed()}
            onRetry={() => void table.refetch()}
          />
        ) : null}
        {table.isSuccess ? (
          <DataModelTableForm
            isPending={update.isPending}
            problem={update.isError ? (
              <DataModelProblem
                error={update.error}
                failed={m.data_model_table_save_failed()}
                variant="inline"
              />
            ) : null}
            submitLabel={m.data_model_save()}
            table={table.data}
            onCancel={() => onOpenChange(false)}
            onSubmit={(input) => update.mutate({
              tableKey,
              label: input.label === table.data.label ? undefined : input.label,
              plural_label: input.plural_label === table.data.plural_label ? undefined : input.plural_label,
              icon: input.icon === (table.data.icon ?? 'folder') ? undefined : input.icon,
            })}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
