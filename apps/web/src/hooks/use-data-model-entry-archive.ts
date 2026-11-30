import { m } from '@repo/i18n/client';
import { toasty } from '@repo/ui/sonner';
import { useQueryClient } from '@tanstack/react-query';
import { dataModelEntriesRefresh, dataModelEntryArchive, dataModelEntryAttempts, dataModelEntryDrop, dataModelEntryRestore, dataModelEntryScope } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelProblem } from '@/services/data-model/data-model.utils';
import type { DataEntry } from '@repo/contracts/universal';
import type { MutationOptions } from '@tanstack/react-query';

export function useDataModelEntryArchive() {
  const queryClient = useQueryClient();

  const run = <T>(options: MutationOptions<T, Error, DataEntry>, entry: DataEntry) => void queryClient.getMutationCache()
    .build(queryClient, {
      ...queryClient.defaultMutationOptions(options),
      mutationKey: DATA_MODEL.archiveKey,
      networkMode: 'always',
      scope: dataModelEntryScope({ entryId: entry.id }),
    })
    .execute(entry)
    .catch(() => null);

  const refresh = () => {
    const editing = dataModelEntryAttempts(queryClient).filter((attempt) => attempt.status === 'pending').map((attempt) => attempt.entry);

    return dataModelEntriesRefresh(queryClient, { busyTables: editing.map((edited) => edited.table_key), busyIds: editing.map((edited) => edited.id) });
  };

  const restore = (archived: DataEntry) => run({
    mutationFn: (entry) => dataModelEntryRestore({ entryId: entry.id }),
    onError: (error, entry) => toasty(dataModelProblem({ error, failed: m.data_model_entry_restore_failed({ name: entry.name }) }), '⚠️'),
    onSuccess: (entry) => {
      dataModelEntryDrop(queryClient, { tableKey: entry.table_key, entryId: entry.id });
      toasty(m.data_model_entry_restored({ name: entry.name }), '✅');
    },
    onSettled: refresh,
  }, archived);

  const archive = (active: DataEntry) => run({
    mutationFn: (entry) => dataModelEntryArchive({ entryId: entry.id }),
    onError: (error, entry) => toasty(dataModelProblem({ error, failed: m.data_model_entry_archive_failed({ name: entry.name }) }), '⚠️'),
    onSuccess: (_removed, entry) => {
      dataModelEntryDrop(queryClient, { tableKey: entry.table_key, entryId: entry.id });

      toasty(m.data_model_entry_archived({ name: entry.name }), '🗃️', {
        id: `data-model-archived-${String(entry.id)}`,
        action: { label: m.data_model_undo(), onClick: () => restore(entry) },
      });
    },
    onSettled: refresh,
  }, active);

  return { archive, restore };
}
