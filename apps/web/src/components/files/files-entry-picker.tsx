import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@repo/ui/command';
import { Skeleton } from '@repo/ui/skeleton';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { match, P } from 'ts-pattern';
import { DataModelIconTable } from '@/components/data-model/data-model-icon';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { dataModelEntriesQuery, dataModelTablesQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelProblem } from '@/services/data-model/data-model.utils';
import IconArrowLeft from '~icons/lucide/arrow-left';
import IconChevronRight from '~icons/lucide/chevron-right';
import type { DataTable } from '@repo/contracts/universal';

interface FilesEntryPickerProps {
  linkedIds: number[]
  onPick: (entryId: number) => void
}

export function FilesEntryPicker({ linkedIds, onPick }: FilesEntryPickerProps) {
  const [table, setTable] = useState<DataTable | null>(null);

  return table === null ? <FilesEntryPickerTables onPick={setTable} /> : (
    <FilesEntryPickerEntries
      linkedIds={linkedIds}
      table={table}
      onBack={() => setTable(null)}
      onPick={onPick}
    />
  );
}

interface FilesEntryPickerTablesProps {
  onPick: (table: DataTable) => void
}

function FilesEntryPickerTables({ onPick }: FilesEntryPickerTablesProps) {
  const [query, setQuery] = useState('');
  const tables = useQuery(dataModelTablesQuery());
  const shown = tables.data?.filter((table) => table.plural_label.toLowerCase().includes(query.trim().toLowerCase())) ?? [];

  return (
    <Command value={query} onValueChange={setQuery}>
      <CommandInput placeholder={m.files_link_table()} />
      <CommandList>
        <FilesEntryPickerState error={tables.error} isPending={tables.isPending} />
        {tables.isSuccess && shown.length === 0 ? <CommandEmpty>{m.files_link_none()}</CommandEmpty> : null}
        <CommandGroup>
          {shown.map((table) => (
            <CommandItem
              key={table.table_key}
              value={table.table_key}
              onClick={() => onPick(table)}
            >
              <span className="text-muted-foreground"><DataModelIconTable className="size-3.5" icon={table.icon} /></span>
              <span className="min-w-0 flex-1 truncate">{table.plural_label}</span>
              <IconChevronRight aria-hidden="true" className="size-3.5 text-muted-foreground" />
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

interface FilesEntryPickerEntriesProps extends FilesEntryPickerProps {
  table: DataTable
  onBack: () => void
}

function FilesEntryPickerEntries({ table, linkedIds, onPick, onBack }: FilesEntryPickerEntriesProps) {
  const [query, setQuery] = useState('');
  const name = useDebouncedValue(query.trim(), DATA_MODEL.searchDelayMs);

  const entries = useInfiniteQuery(dataModelEntriesQuery({
    tableKey: table.table_key,
    name: name || undefined,
    sort: 'name',
  }));

  const shown = (entries.data?.pages.flatMap((page) => page.data) ?? []).filter((entry) => !linkedIds.includes(entry.id));

  return (
    <Command value={query} onValueChange={setQuery}>
      <CommandInput
        placeholder={m.data_model_relation_search({ table: table.plural_label })}
        start={(
          <Button
            aria-label={m.files_link_back()}
            className="shrink-0"
            size="icon-xs"
            title={m.files_link_back()}
            variant="quiet"
            onClick={onBack}
          ><IconArrowLeft /></Button>
        )}
      />
      <CommandList>
        <FilesEntryPickerState error={entries.error} isPending={entries.isPending} />
        {entries.isSuccess && shown.length === 0 ? <CommandEmpty>{m.files_link_none()}</CommandEmpty> : null}
        <CommandGroup>
          {shown.map((entry) => (
            <CommandItem
              key={entry.id}
              value={String(entry.id)}
              onClick={() => onPick(entry.id)}
            >
              <span className="text-muted-foreground"><DataModelIconTable className="size-3.5" icon={table.icon} /></span>
              <span className="min-w-0 flex-1 truncate">{entry.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      {entries.hasNextPage ? <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">{m.data_model_relation_narrow()}</p> : null}
    </Command>
  );
}

interface FilesEntryPickerStateProps {
  error: Error | null
  isPending: boolean
}

function FilesEntryPickerState({ error, isPending }: FilesEntryPickerStateProps) {
  return match({ error, isPending })
    .with({ error: P.nonNullable }, (failed) => <p className="px-3 py-3 text-sm text-foreground" role="alert">{dataModelProblem({ error: failed.error, failed: m.data_model_entries_load_failed() })}</p>)
    .with({ isPending: true }, () => (
      <div className="flex flex-col gap-2 p-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-4 w-28" />
      </div>
    ))
    .otherwise(() => null);
}
