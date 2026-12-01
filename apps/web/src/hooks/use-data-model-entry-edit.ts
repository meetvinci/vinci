import { m } from '@repo/i18n/client';
import { toasty } from '@repo/ui/sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { dataModelEntriesKey, dataModelEntryCache, dataModelEntryQueryKey, dataModelEntryUpdate } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelEntryKey, dataModelFieldName, dataModelProblemField } from '@/services/data-model/data-model.utils';
import { dataRequestProblem } from '@/services/data-request/data-request.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataTable } from '@repo/contracts/universal';

export function useDataModelEntryEdit(table: DataTable, fields: string[]) {
  const queryClient = useQueryClient();
  const [failures, setFailures] = useState<DataModelTypes.DataModelEntryFailure[]>([]);
  const tableKey = table.table;

  const forget = (entryKey: string, columns: string[]) => setFailures((current) => current.filter((failure) => (
    failure.entryKey !== entryKey || !columns.includes(failure.column)
  )));

  const update = useMutation({
    mutationKey: DATA_MODEL.editKey,
    mutationFn: ({ entry, data }: DataModelTypes.DataModelEntryEdit) => dataModelEntryUpdate({
      tableKey,
      entryKey: dataModelEntryKey({ table, entry }),
      fields,
      data,
    }),
    onMutate: async ({ entry, data, shown }) => {
      const entryKey = dataModelEntryKey({ table, entry });

      forget(entryKey, Object.keys(data));
      await queryClient.cancelQueries({ queryKey: dataModelEntriesKey({ tableKey }) });
      await queryClient.cancelQueries({ queryKey: dataModelEntryQueryKey({ tableKey }) });
      dataModelEntryCache(queryClient, {
        tableKey,
        entryKey,
        change: (current) => ({ ...current, ...(shown ?? data) }),
      });
    },
    onSuccess: (saved, { entry }) => dataModelEntryCache(queryClient, {
      tableKey,
      entryKey: dataModelEntryKey({ table, entry }),
      change: (current) => ({ ...current, ...saved }),
    }),
    onError: (error, { entry, data }) => {
      const entryKey = dataModelEntryKey({ table, entry });
      const column = dataModelProblemField(error) ?? Object.keys(data).at(0) ?? '';
      const field = table.fields.find((candidate) => candidate.field === column);

      dataModelEntryCache(queryClient, {
        tableKey,
        entryKey,
        change: (current) => ({ ...current, ...Object.fromEntries(Object.keys(data).map((key) => [key, entry[key] ?? null])) }),
      });
      setFailures((current) => [...current.filter((failure) => failure.entryKey !== entryKey || failure.column !== column), { entryKey, column, data, error }]);
      toasty(dataRequestProblem({ error, failed: m.data_model_entry_save_failed({ field: field ? dataModelFieldName(field) : column }) }), '⚠️');
    },
    onSettled: async (_saved, _error, { data }) => {
      if (Object.keys(data).some((key) => table.fields.find((field) => field.field === key)?.relation)) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: DATA_MODEL.entriesKey }),
          queryClient.invalidateQueries({ queryKey: DATA_MODEL.entryKey }),
          queryClient.invalidateQueries({ queryKey: DATA_MODEL.pickerKey }),
        ]);
      }
    },
  });

  return {
    failures,
    edit: (entry: DataEntry, data: DataModelTypes.DataModelEntryData, shown?: DataModelTypes.DataModelEntryData) => update.mutate({
      table,
      entry,
      data,
      shown,
    }),
    retry: (entry: DataEntry, failure: DataModelTypes.DataModelEntryFailure) => update.mutate({
      table,
      entry,
      data: failure.data,
    }),
  };
}
