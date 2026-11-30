import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@repo/ui/command';
import { Skeleton } from '@repo/ui/skeleton';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { match } from 'ts-pattern';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { dataModelEntriesQuery, dataModelEntryQuery, dataModelTableQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelProblem, dataModelReverseField, dataModelValueLinks } from '@/services/data-model/data-model.utils';
import IconCheck from '~icons/lucide/check';
import { DataModelEntryName } from './data-model-entry-name';
import { DataModelIconTable } from './data-model-icon';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry } from '@repo/contracts/universal';

interface DataModelRelationPickerProps {
  entry: DataEntry
  field: DataModelTypes.DataModelRelationField
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
  onDone: () => void
}

export function DataModelRelationPicker({ entry, field, onCommit, onDone }: DataModelRelationPickerProps) {
  const [query, setQuery] = useState('');
  const [moving, setMoving] = useState<DataEntry | null>(null);
  const name = useDebouncedValue(query.trim(), DATA_MODEL.searchDelayMs);
  const target = useQuery(dataModelTableQuery({ tableKey: field.settings.target_table_key }));

  const candidates = useInfiniteQuery(dataModelEntriesQuery({
    tableKey: field.settings.target_table_key,
    name: name || undefined,
    sort: 'name',
  }));

  const reverse = dataModelReverseField({ field, target: target.data });
  const current = dataModelValueLinks(entry.related[field.field_key]);
  const isReady = target.isSuccess && candidates.isSuccess;
  const loadError = target.error ?? candidates.error;
  const found = isReady ? candidates.data.pages.flatMap((page) => page.data) : [];
  const shown = name === '' ? found.filter((candidate) => !current.includes(candidate.id)) : found;

  const holderOf = (candidate: DataEntry) => {
    const holders = reverse && !reverse.settings.many ? dataModelValueLinks(candidate.related[reverse.field_key]) : [];

    return holders.find((id) => id !== entry.id);
  };

  const hint = match({ hasMore: candidates.hasNextPage, isMany: field.settings.many })
    .with({ hasMore: true }, () => m.data_model_relation_narrow())
    .with({ isMany: true }, () => m.data_model_picker_many())
    .otherwise(() => m.data_model_picker_one());

  const link = (candidate: DataEntry, moves?: DataModelTypes.DataModelEntryMove[]) => {
    onCommit({ patch: { related: { [field.field_key]: field.settings.many ? [...current, candidate.id] : candidate.id } }, moves });

    if (!field.settings.many) {
      onDone();
    }
  };

  const unlink = (entryId: number) => {
    if (field.settings.many) {
      onCommit({ patch: { related: { [field.field_key]: current.filter((id) => id !== entryId) } } });
      return;
    }

    if (!field.required) {
      onCommit({ patch: { related: { [field.field_key]: null } } });
    }

    onDone();
  };

  if (moving && reverse) {
    return (
      <DataModelRelationPickerMove
        candidate={moving}
        entry={entry}
        holderId={holderOf(moving)}
        reverse={reverse}
        onCancel={() => setMoving(null)}
        onConfirm={() => {
          setMoving(null);
          link(moving, [{ entryId: moving.id, fieldKey: reverse.field_key }]);
        }}
      />
    );
  }

  return (
    <Command value={query} onValueChange={setQuery}>
      <CommandInput placeholder={m.data_model_relation_search({ table: target.data?.plural_label ?? field.label })} />
      <CommandList>
        {current.length > 0 && name === '' ? (
          <CommandGroup heading={m.data_model_relation_linked()}>
            {current.map((id) => (
              <CommandItem
                key={id}
                value={`linked-${String(id)}`}
                onClick={() => unlink(id)}
              >
                <IconCheck className="size-4 text-foreground" />
                <DataModelIconTable className="size-3.5 text-muted-foreground" icon={target.data?.icon ?? null} />
                <span className="flex min-w-0 flex-1"><DataModelEntryName entryId={id} /></span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        {!isReady && !loadError ? <div className="flex flex-col gap-2 p-3"><Skeleton className="h-4 w-40" /><Skeleton className="h-4 w-28" /></div> : null}
        {loadError ? (
          <p className="px-3 py-3 text-sm text-foreground" role="alert">{dataModelProblem({ error: loadError, failed: m.data_model_entries_load_failed() })}</p>
        ) : null}
        {isReady && shown.length === 0 ? <CommandEmpty>{name === '' ? m.data_model_relation_none() : m.data_model_relation_no_match()}</CommandEmpty> : null}
        {shown.length > 0 ? (
          <CommandGroup heading={current.length > 0 && name === '' ? m.data_model_relation_others() : undefined}>
            {shown.map((candidate) => {
              const isLinked = current.includes(candidate.id);
              const holderId = isLinked ? undefined : holderOf(candidate);

              const pick = () => match({ isLinked, holderId })
                .with({ isLinked: true }, () => unlink(candidate.id))
                .with({ holderId: undefined }, () => link(candidate))
                .otherwise(() => setMoving(candidate));

              return (
                <CommandItem
                  key={candidate.id}
                  value={String(candidate.id)}
                  onClick={pick}
                >
                  <span className="flex size-4 shrink-0 items-center justify-center">
                    {isLinked ? <IconCheck className="size-4 text-foreground" /> : null}
                  </span>
                  <DataModelIconTable className="size-3.5 text-muted-foreground" icon={target.data?.icon ?? null} />
                  <span className="min-w-0 flex-1 truncate">{candidate.name}</span>
                  {holderId === undefined ? null : (
                    <span className="flex max-w-24 shrink-0 text-xs text-foreground"><DataModelEntryName entryId={holderId} /></span>
                  )}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ) : null}
      </CommandList>
      <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">{hint}</p>
    </Command>
  );
}

interface DataModelRelationPickerMoveProps {
  entry: DataEntry
  candidate: DataEntry
  holderId: number | undefined
  reverse: DataModelTypes.DataModelRelationField
  onCancel: () => void
  onConfirm: () => void
}

function DataModelRelationPickerMove({ entry, candidate, holderId, reverse, onCancel, onConfirm }: DataModelRelationPickerMoveProps) {
  const holder = useQuery({ ...dataModelEntryQuery({ entryId: holderId ?? DATA_MODEL.draftId }), enabled: holderId !== undefined });
  const names = { name: candidate.name, holder: holder.data?.name ?? m.data_model_entry_unknown(), field: reverse.label };

  return (
    <div className="flex flex-col gap-3 p-3">
      <p className="text-sm text-foreground">
        {entry.name === '' ? m.data_model_relation_move_here(names) : m.data_model_relation_move({ ...names, target: entry.name })}
      </p>
      <div className="flex justify-end gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={onCancel}
        >{m.ui_cancel()}</Button>
        <Button
          disabled={holder.isPending}
          size="sm"
          onClick={onConfirm}
        >{m.data_model_relation_move_confirm()}</Button>
      </div>
    </div>
  );
}
