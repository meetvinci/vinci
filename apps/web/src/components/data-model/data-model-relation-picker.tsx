import { dataEntry } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@repo/ui/command';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { match } from 'ts-pattern';
import { dataModelLinkAdd, dataModelLinkDeletes, dataModelLinkItems, dataModelLinkRemove, dataModelLinkTable, dataModelLinkTarget } from '@/services/data-model/data-model-link.utils';
import { dataModelTitleFields, dataModelTitleOf } from '@/services/data-model/data-model-title.utils';
import { dataModelPickerQuery, dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelEntryKey, dataModelTableName } from '@/services/data-model/data-model.utils';
import { dataRequestProblem } from '@/services/data-request/data-request.utils';
import IconCheck from '~icons/lucide/check';
import { DataModelIconTable } from './data-model-icon';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField, DataTable } from '@repo/contracts/universal';

interface DataModelRelationPickerProps {
  field: DataField
  entry: DataEntry
  onCommit: DataModelTypes.DataModelCommit
  onDone: () => void
}

export function DataModelRelationPicker({ field, entry, onCommit, onDone }: DataModelRelationPickerProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const tables = schema.data?.tables ?? [];
  const target = dataModelLinkTarget({ field, tables });

  if (!target) {
    return schema.isPending ? <DataModelRelationPickerLoading /> : <p className="p-3 text-sm text-foreground">{m.data_model_relation_target_missing()}</p>;
  }

  return (
    <DataModelRelationPickerList
      entry={entry}
      field={field}
      tables={tables}
      target={target}
      onCommit={onCommit}
      onDone={onDone}
    />
  );
}

function DataModelRelationPickerLoading() {
  return (
    <div className="flex flex-col gap-2 p-3">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-4 w-28" />
    </div>
  );
}

interface DataModelRelationPickerListProps extends DataModelRelationPickerProps {
  tables: DataTable[]
  target: DataModelTypes.DataModelRelationTarget
}

function DataModelRelationPickerList({ field, entry, tables, target, onCommit, onDone }: DataModelRelationPickerListProps) {
  const [query, setQuery] = useState('');
  const [sent, setSent] = useState('');
  const [asking, setAsking] = useState<{ item: DataModelTypes.DataModelLinked; holder?: string } | null>(null);
  const searching = useRef<ReturnType<typeof setTimeout>>(undefined);
  const holderTable = dataModelLinkTable(tables, field.table);
  const holderField = target.kind === 'list' ? target.linkField : null;
  const titleFields = dataModelTitleFields({ table: target.table, tables });
  const holderFields = holderField && holderTable ? dataModelTitleFields({ table: holderTable, tables }).map((path) => `${holderField}.${path}`) : [];

  const candidates = useQuery(dataModelPickerQuery({
    tableKey: target.table.table,
    fields: [...titleFields, ...holderFields],
    query: sent,
  }));

  const linked = dataModelLinkItems({
    field,
    tables,
    value: entry[field.field],
  });

  const isMany = target.kind !== 'link';
  const isRequired = field.schema?.is_nullable === false;
  const entryKey = holderTable ? dataModelEntryKey({ table: holderTable, entry }) : '';

  const titleOf = (item: DataEntry) => dataModelTitleOf({
    table: target.table,
    tables,
    entry: item,
  });

  useEffect(() => () => clearTimeout(searching.current), []);

  const holderOf = (candidate: DataEntry) => {
    const holder = dataEntry.safeParse(candidate[holderField ?? '']).data;

    return holder && holderTable && dataModelEntryKey({ table: holderTable, entry: holder }) !== entryKey ? dataModelTitleOf({
      table: holderTable,
      tables,
      entry: holder,
    }) : undefined;
  };

  const add = (candidate: DataEntry) => {
    const write = dataModelLinkAdd({
      target,
      field,
      linked,
      entry: candidate,
    });

    onCommit(write.data, write.shown);

    if (!isMany) {
      onDone();
    }
  };

  const remove = (item: DataModelTypes.DataModelLinked) => {
    const write = dataModelLinkRemove({
      target,
      field,
      linked,
      item,
    });

    onCommit(write.data, write.shown);

    if (!isMany) {
      onDone();
    }
  };

  const pick = (item: DataModelTypes.DataModelLinked) => {
    const isLinked = linked.some((candidate) => candidate.key === item.key);
    const holder = isLinked ? undefined : holderOf(item.entry);

    match({ isLinked, holder })
      .with({ isLinked: true }, () => {
        if (dataModelLinkDeletes(field)) {
          setAsking({ item });
          return;
        }

        if (isMany || !isRequired) {
          remove(linked.find((candidate) => candidate.key === item.key) ?? item);
          return;
        }

        onDone();
      })
      .with({ holder: undefined }, () => add(item.entry))
      .otherwise(() => setAsking({ item, holder }));
  };

  if (asking) {
    return (
      <DataModelRelationPickerAsk
        holder={asking.holder}
        name={titleOf(asking.item.entry)}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);

          if (asking.holder === undefined) {
            remove(linked.find((candidate) => candidate.key === asking.item.key) ?? asking.item);
            return;
          }

          add(asking.item.entry);
        }}
      />
    );
  }

  const found = (candidates.data ?? []).flatMap((candidate) => {
    const key = dataModelEntryKey({ table: target.table, entry: candidate });

    return key === DATA_MODEL.draftKey ? [] : [{ key, removeKey: key, entry: candidate }];
  });

  const others = sent === '' ? found.filter((item) => !linked.some((candidate) => candidate.key === item.key)) : found;

  const hint = match({ hasMore: (candidates.data?.length ?? 0) >= DATA_MODEL.pickerSize, kind: target.kind })
    .with({ hasMore: true }, () => m.data_model_relation_narrow())
    .when(() => dataModelLinkDeletes(field), () => m.data_model_relation_list_deletes())
    .with({ kind: 'link' }, () => (isRequired ? m.data_model_relation_pick_one_required() : m.data_model_picker_one()))
    .otherwise(() => m.data_model_picker_many());

  return (
    <Command
      value={query}
      onValueChange={(text) => {
        setQuery(text);
        clearTimeout(searching.current);
        searching.current = setTimeout(() => setSent(text.trim()), text === '' ? 0 : DATA_MODEL.searchDelayMs);
      }}
    >
      <CommandInput placeholder={m.data_model_relation_search({ table: dataModelTableName({ table: target.table, isPlural: true }) })} />
      <CommandList>
        {linked.length > 0 && sent === '' ? (
          <CommandGroup heading={m.data_model_relation_linked()}>
            {linked.map((item) => (
              <DataModelRelationPickerItem
                isLinked
                icon={target.table.meta?.icon ?? null}
                key={`linked-${item.key}`}
                title={titleOf(item.entry)}
                value={`linked-${item.key}`}
                onPick={() => pick(item)}
              />
            ))}
          </CommandGroup>
        ) : null}
        {candidates.isPending ? <DataModelRelationPickerLoading /> : null}
        {candidates.isError ? (
          <p className="px-3 py-3 text-sm text-foreground" role="alert">{dataRequestProblem({ error: candidates.error, failed: m.data_model_entries_load_failed() })}</p>
        ) : null}
        {candidates.isSuccess && others.length === 0 ? <CommandEmpty>{sent === '' ? m.data_model_relation_none() : m.data_model_relation_no_match()}</CommandEmpty> : null}
        {others.length > 0 ? (
          <CommandGroup heading={linked.length > 0 && sent === '' ? m.data_model_relation_others() : undefined}>
            {others.map((item) => (
              <DataModelRelationPickerItem
                holder={linked.some((candidate) => candidate.key === item.key) ? undefined : holderOf(item.entry)}
                icon={target.table.meta?.icon ?? null}
                isLinked={linked.some((candidate) => candidate.key === item.key)}
                key={item.key}
                title={titleOf(item.entry)}
                value={item.key}
                onPick={() => pick(item)}
              />
            ))}
          </CommandGroup>
        ) : null}
      </CommandList>
      <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">{hint}</p>
    </Command>
  );
}

interface DataModelRelationPickerItemProps {
  value: string
  title: string
  icon: string | null
  isLinked: boolean
  holder?: string | undefined
  onPick: () => void
}

function DataModelRelationPickerItem({ value, title, icon, isLinked, holder, onPick }: DataModelRelationPickerItemProps) {
  return (
    <CommandItem value={value} onClick={onPick}>
      <span className="flex size-4 shrink-0 items-center justify-center">
        {isLinked ? <IconCheck className="size-4 text-foreground" /> : null}
      </span>
      <DataModelIconTable className="size-3.5 shrink-0 text-muted-foreground" icon={icon} />
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {holder === undefined ? null : <span className="max-w-28 shrink-0 truncate text-xs text-muted-foreground">{holder}</span>}
    </CommandItem>
  );
}

interface DataModelRelationPickerAskProps {
  name: string
  holder: string | undefined
  onCancel: () => void
  onConfirm: () => void
}

function DataModelRelationPickerAsk({ name, holder, onCancel, onConfirm }: DataModelRelationPickerAskProps) {
  return (
    <div className="flex flex-col gap-3 p-3">
      <p className="text-sm text-foreground">
        {holder === undefined ? m.data_model_relation_delete_ask({ name }) : m.data_model_relation_move({ name, holder })}
      </p>
      <div className="flex justify-end gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={onCancel}
        >{m.ui_cancel()}</Button>
        <Button
          size="sm"
          variant={holder === undefined ? 'destructive' : 'default'}
          onClick={onConfirm}
        >{holder === undefined ? m.data_model_relation_delete() : m.data_model_relation_move_confirm()}</Button>
      </div>
    </div>
  );
}
