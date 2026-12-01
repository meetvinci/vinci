import { m } from '@repo/i18n/client';
import { toasty } from '@repo/ui/sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dataModelTitleOf } from '@/services/data-model/data-model-title.utils';
import { dataModelEntriesKey, dataModelEntryDrop, dataModelEntryQueryKey, dataModelEntryUpdate, dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { dataModelArchiveValue, dataModelEntryKey, dataModelPrimaryKey } from '@/services/data-model/data-model.utils';
import { dataRequestProblem } from '@/services/data-request/data-request.utils';
import type { DataEntry, DataTable } from '@repo/contracts/universal';

export function useDataModelEntryArchive(table: DataTable) {
  const queryClient = useQueryClient();
  const tables = useQuery(dataModelSchemaQuery()).data?.tables ?? [];
  const archive = table.meta?.archive_field ?? null;
  const keyField = dataModelPrimaryKey(table)?.field ?? '';

  const move = useMutation({
    mutationFn: ({ entry, isArchived }: { entry: DataEntry; isArchived: boolean }) => dataModelEntryUpdate({
      tableKey: table.table,
      entryKey: dataModelEntryKey({ table, entry }),
      fields: [keyField],
      data: { [archive ?? '']: dataModelArchiveValue(table, isArchived) },
    }),
    onError: (error, { entry, isArchived }) => {
      const name = dataModelTitleOf({
        table,
        tables,
        entry,
      });

      toasty(dataRequestProblem({ error, failed: isArchived ? m.data_model_entry_archive_failed({ name }) : m.data_model_entry_unarchive_failed({ name }) }), '⚠️');
    },
    onSuccess: (_saved, { entry, isArchived }) => {
      const name = dataModelTitleOf({
        table,
        tables,
        entry,
      });

      dataModelEntryDrop(queryClient, { tableKey: table.table, entryKey: dataModelEntryKey({ table, entry }) });
      toasty(isArchived ? m.data_model_entry_archived({ name }) : m.data_model_entry_unarchived({ name }), isArchived ? '🗃️' : '✅', {
        id: `data-model-archived-${table.table}-${dataModelEntryKey({ table, entry })}`,
        action: { label: m.data_model_undo(), onClick: () => move.mutate({ entry, isArchived: !isArchived }) },
      });
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: dataModelEntriesKey({ tableKey: table.table }) }),
      queryClient.invalidateQueries({ queryKey: dataModelEntryQueryKey({ tableKey: table.table }) }),
    ]),
  });

  return {
    canArchive: archive !== null,
    archive: (entry: DataEntry) => move.mutate({ entry, isArchived: true }),
    unarchive: (entry: DataEntry) => move.mutate({ entry, isArchived: false }),
  };
}
