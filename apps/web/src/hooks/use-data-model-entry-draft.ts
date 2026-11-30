import { m } from '@repo/i18n/client';
import { toasty } from '@repo/ui/sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { dataModelEntriesKey, dataModelEntryAdd, dataModelEntryAppend, dataModelEntryRefresh } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelMissing, dataModelProblem, dataModelRelationFields, dataModelReverseField, dataModelValueLinks } from '@/services/data-model/data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry } from '@repo/contracts/universal';

export function useDataModelEntryDraft({ table, listKey, link, onCreated }: DataModelTypes.DataModelEntryDraftParams) {
  const queryClient = useQueryClient();
  const reverse = link && dataModelReverseField({ field: link.field, target: table });
  const own = reverse && !reverse.settings.many ? reverse : undefined;
  const fields = table.fields.filter((field) => field.field_key !== reverse?.field_key);

  const fresh = (): DataModelTypes.DataModelEntryDraft => ({
    name: '',
    values: {},
    related: own && link ? { [own.field_key]: link.entry.id } : {},
    moves: [],
  });

  const [draft, setDraft] = useState<DataModelTypes.DataModelEntryDraft | null>(link ? fresh : null);
  const latest = useRef(draft);
  const frozen = useRef<DataModelTypes.DataModelFrozen<DataModelTypes.DataModelEntryNew> | null>(null);

  const change = (next: DataModelTypes.DataModelEntryDraft | null) => {
    latest.current = next;
    setDraft(next);
  };

  const create = useMutation({
    mutationFn: dataModelEntryAdd,
    onError: (error, { draft: failed }) => toasty(dataModelProblem({ error, failed: m.data_model_entry_create_failed({ name: failed.name }) }), '⚠️'),
    onSuccess: async (entry, { draft: created }) => {
      frozen.current = null;

      if (listKey) {
        dataModelEntryAppend(queryClient, { queryKey: listKey, entry });
      }

      if (link) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: dataModelEntriesKey({ tableKey: table.table_key }) }),
          dataModelEntryRefresh(queryClient, { tableKey: link.entry.table_key, entryId: link.entry.id }),
        ]);
      }

      const linked = dataModelRelationFields(table.fields).filter((field) => dataModelValueLinks(created.related[field.field_key]).length > 0);

      await Promise.all(linked
        .map((field) => field.settings.target_table_key)
        .filter((tableKey) => tableKey !== table.table_key || created.moves.length > 0)
        .map((tableKey) => queryClient.invalidateQueries({ queryKey: dataModelEntriesKey({ tableKey }) })));
    },
  });

  const save = (step?: DataModelTypes.DataModelCellStep) => {
    const next = latest.current;

    if (!next || create.isPending || next.name.trim() === '' || dataModelMissing({ fields, draft: next }).length > 0) {
      return;
    }

    const linkedIds = Object.values(next.related).flatMap((links) => dataModelValueLinks(links));
    const unchecked = Object.fromEntries(fields.filter((field) => field.kind === 'boolean' && field.required).map((field) => [field.field_key, false]));

    const input = {
      table,
      draft: {
        ...next,
        values: { ...unchecked, ...next.values },
        moves: next.moves.filter((move) => linkedIds.includes(move.entryId)),
      },
      link: own ? undefined : link,
    };

    const signature = JSON.stringify([table.table_key, input.draft, input.link?.entry.id, input.link?.field.settings]);
    const variables = frozen.current?.signature === signature ? frozen.current.variables : { ...input, idempotencyKey: crypto.randomUUID() };

    frozen.current = { signature, variables };

    create.mutate(variables, {
      onSuccess: (entry) => {
        change(null);
        onCreated(entry, step);
      },
    });
  };

  const entry: DataEntry | null = draft && {
    id: DATA_MODEL.draftId,
    table_key: table.table_key,
    name: draft.name,
    values: draft.values,
    related: draft.related,
    deleted_at: null,
  };

  return {
    entry,
    isSaving: create.isPending,
    error: create.error,
    missing: draft && draft.name !== '' ? dataModelMissing({ fields, draft }) : [],
    start: () => change(fresh()),
    discard: () => change(null),
    save,
    finish: (step?: DataModelTypes.DataModelCellStep) => {
      const current = latest.current;
      const isUntouched = current?.name === '' && Object.keys(current.values).length === 0 && Object.keys(current.related).length === 0;

      if (isUntouched && step === undefined) {
        change(null);
        return;
      }

      save(step);
    },
    commit: ({ patch, moves = [] }: DataModelTypes.DataModelEntryCommit) => {
      const current = latest.current;

      if (current) {
        change({
          name: patch.name ?? current.name,
          values: { ...current.values, ...patch.values },
          related: { ...current.related, ...patch.related },
          moves: [...current.moves.filter((move) => !moves.some((item) => item.entryId === move.entryId && item.fieldKey === move.fieldKey)), ...moves],
        });
      }
    },
  };
}
