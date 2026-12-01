import { m } from '@repo/i18n/client';
import { toasty } from '@repo/ui/sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { dataModelEntryAppend, dataModelEntryCreate } from '@/services/data-model/data-model.client';
import { dataModelCanEdit, dataModelColumns, dataModelEntryKey, dataModelIsRequired, dataModelKind, dataModelValueIsEmpty } from '@/services/data-model/data-model.utils';
import { dataRequestProblem } from '@/services/data-request/data-request.utils';
import type * as DataModelTypes from '@/types/data-model.types';

export function useDataModelEntryDraft({ table, listKey, fields, onCreated }: DataModelTypes.DataModelEntryDraftParams) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<DataModelTypes.DataModelEntryData | null>(null);
  const [shown, setShown] = useState<DataModelTypes.DataModelEntryData>({});
  const latest = useRef(draft);
  const required = dataModelColumns(table).filter((field) => dataModelIsRequired(field) && dataModelCanEdit(field, true));

  const change = (next: DataModelTypes.DataModelEntryData | null) => {
    latest.current = next;
    setDraft(next);

    if (next === null) {
      setShown({});
    }
  };

  const missingIn = (data: DataModelTypes.DataModelEntryData) => required.filter((field) => dataModelKind(field) !== 'boolean' && dataModelValueIsEmpty(data[field.field]));

  const create = useMutation({
    mutationFn: dataModelEntryCreate,
    onError: (error) => toasty(dataRequestProblem({ error, failed: m.data_model_entry_create_failed() }), '⚠️'),
    onSuccess: (entry) => dataModelEntryAppend(queryClient, { queryKey: listKey, entry }),
  });

  const save = (step?: DataModelTypes.DataModelCellStep) => {
    const next = latest.current;

    if (!next || create.isPending || Object.keys(next).length === 0 || missingIn(next).length > 0) {
      return;
    }

    const unchecked = Object.fromEntries(required.filter((field) => dataModelKind(field) === 'boolean').map((field) => [field.field, false]));

    create.mutate({
      tableKey: table.table,
      fields,
      data: { ...unchecked, ...next },
    }, {
      onSuccess: (entry) => {
        change(null);
        onCreated(dataModelEntryKey({ table, entry }), step);
      },
    });
  };

  return {
    entry: draft && { ...draft, ...shown },
    isSaving: create.isPending,
    missing: draft && Object.keys(draft).length > 0 ? missingIn(draft) : [],
    start: () => change({}),
    discard: () => change(null),
    save,
    finish: (step?: DataModelTypes.DataModelCellStep) => {
      if (latest.current && Object.keys(latest.current).length === 0 && step === undefined) {
        change(null);
        return;
      }

      save(step);
    },
    commit: (data: DataModelTypes.DataModelEntryData, extra?: DataModelTypes.DataModelEntryData) => {
      if (!latest.current) {
        return;
      }

      change({ ...latest.current, ...data });
      setShown((current) => ({ ...Object.fromEntries(Object.entries(current).filter(([key]) => !(key in data))), ...extra }));
    },
  };
}
