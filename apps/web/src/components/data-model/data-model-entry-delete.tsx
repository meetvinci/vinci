import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelTitleOf } from '@/services/data-model/data-model-title.utils';
import { dataModelEntriesKey, dataModelEntryCached, dataModelEntryDrop, dataModelEntryRemove, dataModelSchemaQuery } from '@/services/data-model/data-model.client';

interface DataModelEntryDeleteProps {
  tableKey: string
  entryKey: string
  onOpenChange: (isOpen: boolean) => void
}

export function DataModelEntryDelete({ tableKey, entryKey, onOpenChange }: DataModelEntryDeleteProps) {
  const queryClient = useQueryClient();
  const tables = useQuery(dataModelSchemaQuery()).data?.tables ?? [];
  const table = tables.find((item) => item.table === tableKey);
  const entry = dataModelEntryCached(queryClient, { tableKey, entryKey });

  const remove = useMutation({
    mutationFn: dataModelEntryRemove,
    onSuccess: async () => {
      dataModelEntryDrop(queryClient, { tableKey, entryKey });
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: dataModelEntriesKey({ tableKey }) });
    },
  });

  return (
    <ConfirmationDialog
      confirmLabel={m.data_model_entry_delete()}
      details={remove.isError ? (
        <DataProblem
          error={remove.error}
          failed={m.data_model_entry_delete_failed()}
          variant="inline"
        />
      ) : null}
      pending={remove.isPending}
      size="md"
      title={m.data_model_entry_delete_title({ name: table && entry ? dataModelTitleOf({
        table,
        tables,
        entry,
      }) : entryKey })}
      variant="destructive"
      onConfirm={() => remove.mutate({ tableKey, entryKey })}
      onOpenChange={onOpenChange}
    >
      {m.data_model_entry_delete_description()}
    </ConfirmationDialog>
  );
}
