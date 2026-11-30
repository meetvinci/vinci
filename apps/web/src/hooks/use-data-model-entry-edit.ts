import { m } from '@repo/i18n/client';
import { toasty } from '@repo/ui/sonner';
import { useQueryClient } from '@tanstack/react-query';
import { dataModelEntriesKey, dataModelEntriesRefresh, dataModelEntryAttempts, dataModelEntryCache, dataModelEntryPrune, dataModelEntrySave, dataModelEntryScope } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelEntryLoad, dataModelEntryPatched, dataModelProblem, dataModelRelationFields } from '@/services/data-model/data-model.utils';
import type { DataModelEntryCommit, DataModelEntryEdit } from '@/types/data-model.types';
import type { DataEntry, DataField } from '@repo/contracts/universal';
import type { MutationOptions } from '@tanstack/react-query';

export function useDataModelEntryEdit(fields: DataField[]) {
  const queryClient = useQueryClient();

  const queued = (idempotencyKey: string) => dataModelEntryAttempts(queryClient)
    .filter((attempt) => attempt.status === 'pending' && attempt.idempotencyKey !== idempotencyKey);

  const edit: MutationOptions<DataEntry | null, Error, DataModelEntryEdit> = {
    mutationKey: DATA_MODEL.editKey,
    gcTime: Infinity,
    networkMode: 'always',
    mutationFn: dataModelEntrySave,
    onMutate: async ({ entry, patch, idempotencyKey }) => {
      if (queued(idempotencyKey).every((attempt) => attempt.entry.id !== entry.id)) {
        queryClient.setQueryData<DataEntry>([...DATA_MODEL.confirmedKey, entry.id], entry);
      }

      dataModelEntryPrune(queryClient, { dismissed: [] });
      await queryClient.cancelQueries({ queryKey: dataModelEntriesKey({ tableKey: entry.table_key }) });

      dataModelEntryCache(queryClient, {
        tableKey: entry.table_key,
        entryId: entry.id,
        change: (current) => dataModelEntryPatched({ entry: current, patch }),
      });
    },
    onSuccess: (saved, { entry, patch }) => {
      queryClient.setQueryData<DataEntry>(
        [...DATA_MODEL.confirmedKey, entry.id],
        (confirmed) => saved ?? (confirmed && dataModelEntryPatched({ entry: confirmed, patch })),
      );
    },
    onError: (error, { entry, idempotencyKey }) => {
      const confirmed = queryClient.getQueryData<DataEntry>([...DATA_MODEL.confirmedKey, entry.id]) ?? entry;

      const shown = queued(idempotencyKey)
        .filter((attempt) => attempt.entry.id === entry.id)
        .reduce((current, attempt) => dataModelEntryPatched({ entry: current, patch: attempt.commit.patch }), confirmed);

      dataModelEntryCache(queryClient, {
        tableKey: entry.table_key,
        entryId: entry.id,
        change: () => shown,
      });

      toasty(dataModelProblem({ error, failed: m.data_model_entry_save_failed({ name: entry.name }) }), '⚠️');
    },
    onSettled: async (saved, error, { entry, patch, moves = [], fields: definitions, idempotencyKey }) => {
      const linked = dataModelRelationFields(definitions).filter((field) => Object.hasOwn(patch.related ?? {}, field.field_key));
      const others = queued(idempotencyKey).map((attempt) => attempt.entry);

      if (!error && linked.length > 0) {
        await dataModelEntriesRefresh(queryClient, {
          tableKeys: [...linked.map((field) => field.settings.target_table_key), ...(moves.length > 0 ? [entry.table_key] : [])],
          busyTables: others.map((other) => other.table_key),
          busyIds: [entry.id, ...others.map((other) => other.id)],
        });
      }

      const isLast = () => queued(idempotencyKey).every((attempt) => attempt.entry.id !== entry.id);
      const fresh = isLast() ? saved ?? await dataModelEntryLoad(entry.id).catch(() => null) : null;

      if (fresh && isLast()) {
        dataModelEntryCache(queryClient, {
          tableKey: entry.table_key,
          entryId: entry.id,
          change: () => fresh,
        });
      }

      if (isLast()) {
        queryClient.removeQueries({ queryKey: [...DATA_MODEL.confirmedKey, entry.id], exact: true });
      }

      if (queued(idempotencyKey).every((attempt) => attempt.entry.table_key !== entry.table_key)) {
        await queryClient.refetchQueries({
          queryKey: dataModelEntriesKey({ tableKey: entry.table_key }),
          type: 'active',
          predicate: (query) => query.state.status === 'pending' || query.state.isInvalidated,
        });
      }

      dataModelEntryPrune(queryClient, { dismissed: [] });
    },
  };

  return (entry: DataEntry, commit: DataModelEntryCommit) => void queryClient.getMutationCache()
    .build(queryClient, { ...queryClient.defaultMutationOptions(edit), scope: dataModelEntryScope({ entryId: entry.id }) })
    .execute({
      ...commit,
      entry,
      fields,
      idempotencyKey: crypto.randomUUID(),
    })
    .catch(() => null);
}
