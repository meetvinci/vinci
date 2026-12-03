import { m } from '@repo/i18n/client';
import { getLocale } from '@repo/i18n/runtime';
import { Button } from '@repo/ui/button';
import { Skeleton } from '@repo/ui/skeleton';
import { Table, TableBody, TableCell, TableRow } from '@repo/ui/table';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import { match } from 'ts-pattern';
import { DataMore } from '@/components/data/data-more';
import { DataProblem } from '@/components/data/data-problem';
import { useDataModelEntryArchive } from '@/hooks/use-data-model-entry-archive';
import { useDataModelEntryDraft } from '@/hooks/use-data-model-entry-draft';
import { useDataModelEntryEdit } from '@/hooks/use-data-model-entry-edit';
import { dataModelTitleRead } from '@/services/data-model/data-model-title.utils';
import { dataModelSheetQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelCanEdit, dataModelColumns, dataModelEntryKey, dataModelFieldEntryIsEmpty, dataModelFieldName, dataModelIsArchived, dataModelKind, dataModelPrimaryKey, dataModelTableName } from '@/services/data-model/data-model.utils';
import IconPlus from '~icons/lucide/plus';
import { DataModelSheetEmpty } from './data-model-sheet-empty';
import { DataModelSheetHead } from './data-model-sheet-head';
import { DataModelSheetRow } from './data-model-sheet-row';
import { DataModelSheetToolbar } from './data-model-sheet-toolbar';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataSheetSearch, DataTable } from '@repo/contracts/universal';
import type { KeyboardEvent, MouseEvent } from 'react';

interface DataModelSheetGridProps {
  table: DataTable
  tables: DataTable[]
  openKey: string | undefined
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
}

export function DataModelSheetGrid({ table, tables, openKey, search, onSearch }: DataModelSheetGridProps) {
  const navigate = useNavigate();
  const grid = useRef<HTMLTableElement>(null);
  const closed = useRef<DataModelTypes.DataModelCellRef | null>(null);
  const searching = useRef<ReturnType<typeof setTimeout>>(undefined);
  const gridId = useId();
  const term = search.query ?? '';
  const [query, setQuery] = useState(term);
  const [sent, setSent] = useState(term);
  const [seen, setSeen] = useState(term);
  const [active, setActive] = useState<DataModelTypes.DataModelCellRef | null>(null);
  const [edited, setEdited] = useState<DataModelTypes.DataModelCellEditing | null>(null);
  const isArchived = search.archived === true;
  const columns = dataModelColumns(table);
  const keys = columns.map((field) => field.field);

  const fields = dataModelTitleRead({
    table,
    tables,
    fields: columns,
  });

  const list = dataModelSheetQuery({
    table,
    search,
    fields,
  });

  useEffect(() => () => clearTimeout(searching.current), []);

  if (seen !== term) {
    setSeen(term);

    if (term !== sent) {
      setSent(term);
      setQuery(term);
    }
  }

  const send = (next: DataSheetSearch) => {
    setSent(next.query ?? '');
    onSearch(next);
  };

  const changeQuery = (text: string) => {
    setQuery(text);
    clearTimeout(searching.current);
    searching.current = setTimeout(() => send({ ...search, query: text.trim() || undefined }), text === '' ? 0 : DATA_MODEL.searchDelayMs);
  };

  const changeSearch = (next: DataSheetSearch) => {
    clearTimeout(searching.current);
    send({ ...next, query: query.trim() || undefined });
  };

  const entries = useInfiniteQuery(list);
  const { failures, edit, retry } = useDataModelEntryEdit(table, fields);
  const { canArchive, archive, unarchive } = useDataModelEntryArchive(table);

  const focusGrid = () => requestAnimationFrame(() => {
    if (document.activeElement === document.body || grid.current?.contains(document.activeElement)) {
      grid.current?.focus({ preventScroll: true });
    }
  });

  const draft = useDataModelEntryDraft({
    table,
    listKey: list.queryKey,
    fields,
    onCreated: (entryKey, step) => {
      if (step === 'down') {
        draft.start();
        setActive({ entryKey: DATA_MODEL.draftKey, column: keys.at(0) ?? '' });
        setEdited({});

        return;
      }

      setActive((current) => (current?.entryKey === DATA_MODEL.draftKey ? { ...current, entryKey } : current));
      focusGrid();
    },
  });

  const hasKey = dataModelPrimaryKey(table) !== undefined;
  const pageEntries = entries.data?.pages.flatMap((page) => page.data) ?? [];
  const loaded = [...new Map(pageEntries.map((entry, index) => [hasKey ? dataModelEntryKey({ table, entry }) : `#${String(index)}`, entry])).entries()];
  const rows: [string, DataEntry][] = draft.entry ? [...loaded, [DATA_MODEL.draftKey, draft.entry]] : loaded;
  const isShown = active !== null && keys.includes(active.column) && rows.some(([key]) => key === active.entryKey);
  const editing = isShown ? edited : null;
  const width = DATA_MODEL.gutterWidth + columns.reduce((sum, field) => sum + DATA_MODEL.widths[dataModelKind(field)], 0) + DATA_MODEL.addWidth;
  const count = entries.data?.pages.at(0)?.meta?.filter_count;
  const isLocked = (entryKey: string) => !hasKey || isArchived || (entryKey === DATA_MODEL.draftKey && draft.isSaving);
  const fieldOf = (column: string) => columns.find((field) => field.field === column);

  const kindOf = (column: string) => {
    const field = fieldOf(column);

    return field ? dataModelKind(field) : null;
  };

  const canEdit = (entryKey: string, column: string) => {
    const field = fieldOf(column);

    return field !== undefined && !isLocked(entryKey) && dataModelCanEdit(field, entryKey === DATA_MODEL.draftKey);
  };

  useEffect(() => {
    grid.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active?.entryKey, active?.column]);

  function startDraft() {
    if (!hasKey) {
      return;
    }

    if (!draft.entry) {
      draft.start();
    }

    setActive({ entryKey: DATA_MODEL.draftKey, column: keys.find((key) => canEdit(DATA_MODEL.draftKey, key)) ?? keys.at(0) ?? '' });
    setEdited({});
  }

  const move = (rowStep: number, columnStep: number) => {
    const row = rows.at(Math.min(Math.max(rows.findIndex(([key]) => key === active?.entryKey) + rowStep, 0), rows.length - 1));
    const column = keys.at(Math.min(Math.max(keys.indexOf(active?.column ?? keys.at(0) ?? '') + columnStep, 0), keys.length - 1));

    if (row && column) {
      setActive({ entryKey: row[0], column });
      setEdited(null);
    }
  };

  const finish = (entryKey: string, step?: DataModelTypes.DataModelCellStep) => {
    closed.current = active;
    setTimeout(() => {
      closed.current = null;
    }, DATA_MODEL.reopenDelayMs);
    setEdited(null);

    match(step)
      .with('down', () => move(1, 0))
      .with('next', () => move(0, 1))
      .with('previous', () => move(0, -1))
      .otherwise(() => undefined);

    focusGrid();

    if (entryKey === DATA_MODEL.draftKey) {
      draft.finish(step);
    }
  };

  const commit = (entryKey: string, entry: DataEntry, data: DataModelTypes.DataModelEntryData, shown?: DataModelTypes.DataModelEntryData) => {
    if (entryKey !== DATA_MODEL.draftKey) {
      edit(entry, data, shown);
      return;
    }

    draft.commit(data, shown);

    if (editing === null) {
      draft.save();
    }
  };

  const clear = (entryKey: string, entry: DataEntry, column: string) => {
    const field = fieldOf(column);

    const kind = kindOf(column);

    if (kind === 'multi_select' || kind === 'list' || kind === 'many') {
      setEdited({});
      return;
    }

    if (!field || field.schema?.is_nullable === false || dataModelFieldEntryIsEmpty({ field, entry })) {
      return;
    }

    commit(entryKey, entry, { [column]: null });
  };

  const onClick = (event: MouseEvent<HTMLTableElement>) => {
    const cell = event.target instanceof Element && event.currentTarget.contains(event.target) ? event.target.closest<HTMLElement>('[data-column]') : null;
    const entryKey = cell?.dataset.entry;
    const column = cell?.dataset.column;

    if (entryKey === undefined || column === undefined || editing || !rows.some(([key]) => key === entryKey)) {
      return;
    }

    const isSame = active?.entryKey === entryKey && active.column === column;
    const isClosing = closed.current?.entryKey === entryKey && closed.current.column === column;
    setActive({ entryKey, column });
    setEdited(isSame && !isClosing && kindOf(column) !== 'boolean' && canEdit(entryKey, column) ? {} : null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    const { target, key } = event;

    if (editing || !(target instanceof HTMLElement) || !event.currentTarget.contains(target) || target.closest('thead')) {
      return;
    }

    const row = rows.find(([entryKey]) => entryKey === active?.entryKey);

    if (!active || !row) {
      const first = rows.at(0);

      if (key === 'ArrowDown' && first) {
        event.preventDefault();
        setActive({ entryKey: first[0], column: keys.at(0) ?? '' });
      }

      return;
    }

    const [entryKey, entry] = row;
    const kind = kindOf(active.column);
    const isEditable = canEdit(entryKey, active.column) && target.closest('button, a') === null;
    const index = keys.indexOf(active.column);

    const handled = match(key)
      .with('ArrowUp', () => move(-1, 0))
      .with('ArrowDown', () => move(1, 0))
      .with('ArrowLeft', () => move(0, -1))
      .with('ArrowRight', () => move(0, 1))
      .with('Escape', () => {
        setActive(null);
        setEdited(null);
      })
      .when(() => key === 'Tab' && (event.shiftKey ? index > 0 : index < keys.length - 1), () => move(0, event.shiftKey ? -1 : 1))
      .when(() => key === ' ' && hasKey && entryKey !== DATA_MODEL.draftKey && target.closest('button, a') === null, () => void navigate({
        to: '/data-model/$tableKey/entries/$entryKey',
        params: { tableKey: table.table, entryKey },
        search: true,
      }))
      .when(() => !isEditable, () => false)
      .with('Enter', () => (kind === 'boolean' ? commit(entryKey, entry, { [active.column]: entry[active.column] !== true }) : setEdited({})))
      .with('Backspace', 'Delete', () => clear(entryKey, entry, active.column))
      .when(() => key.length === 1 && key !== ' ' && kind !== 'boolean' && !event.metaKey && !event.ctrlKey && !event.altKey, () => setEdited({ seed: key }))
      .otherwise(() => false);

    if (handled !== false) {
      event.preventDefault();
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <DataModelSheetToolbar
        query={query}
        search={search}
        table={table}
        onNew={startDraft}
        onQuery={changeQuery}
        onSearch={changeSearch}
      />
      <div className="min-h-0 flex-1 overflow-auto">
        <Table
          aria-activedescendant={isShown ? `${gridId}-${active.entryKey}-${active.column}` : undefined}
          aria-label={dataModelTableName({ table, isPlural: true })}
          ref={grid}
          role="grid"
          style={{ width }}
          tabIndex={0}
          variant="sheet"
          onClick={onClick}
          onFocus={(event) => {
            const first = rows.at(0);

            if (event.target === event.currentTarget && !active && first) {
              setActive({ entryKey: first[0], column: keys.at(0) ?? '' });
              setEdited(null);
            }
          }}
          onKeyDown={onKeyDown}
        >
          <colgroup>
            <col style={{ width: DATA_MODEL.gutterWidth }} />
            {columns.map((field) => <col key={field.field} style={{ width: DATA_MODEL.widths[dataModelKind(field)] }} />)}
            <col style={{ width: DATA_MODEL.addWidth }} />
          </colgroup>
          <DataModelSheetHead
            columns={columns}
            search={search}
            table={table}
            onSearch={changeSearch}
          />
          <TableBody>
            {entries.isPending ? Array.from({ length: DATA_MODEL.skeletonRows }, (_, row) => (
              <TableRow key={row}>
                <TableCell aria-hidden="true" />
                {keys.map((column) => <TableCell key={column}><Skeleton className="mx-2 h-3.5 w-2/3" /></TableCell>)}
                <TableCell aria-hidden="true" />
              </TableRow>
            )) : null}
            {rows.map(([entryKey, entry]) => (
              <DataModelSheetRow
                activeColumn={active?.entryKey === entryKey ? active.column : null}
                canArchive={canArchive}
                columns={columns}
                editing={editing}
                entry={entry}
                entryKey={entryKey}
                failures={failures.filter((failure) => failure.entryKey === entryKey)}
                idPrefix={`${gridId}-${entryKey}`}
                isOpen={openKey === entryKey}
                key={entryKey}
                state={match(entryKey)
                  .with(DATA_MODEL.draftKey, () => (draft.isSaving ? 'saving' as const : 'draft' as const))
                  .when(() => !hasKey, () => 'locked' as const)
                  .otherwise(() => (dataModelIsArchived({ table, entry }) ? 'archived' as const : 'active' as const))}
                table={table}
                tables={tables}
                onArchive={() => archive(entry)}
                onCommit={(data, shown) => commit(entryKey, entry, data, shown)}
                onDiscard={draft.discard}
                onDone={(step) => finish(entryKey, step)}
                onRetry={(failure) => retry(entry, failure)}
                onUnarchive={() => unarchive(entry)}
              />
            ))}
            {entries.isSuccess && !isArchived && !draft.entry && loaded.length > 0 ? (
              <TableRow>
                <TableCell colSpan={keys.length + 2}>
                  <Button
                    className="sticky left-0"
                    size="sm"
                    variant="quiet"
                    onClick={startDraft}
                  >
                    <IconPlus />
                    {m.data_model_entry_new()}
                  </Button>
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
        {entries.isError ? (
          <DataProblem
            error={entries.error}
            failed={m.data_model_entries_load_failed()}
            onRetry={() => void entries.refetch()}
          />
        ) : null}
        {entries.isSuccess && rows.length === 0 ? (
          <DataModelSheetEmpty
            isArchived={isArchived}
            query={term}
            table={table}
            onClear={() => changeQuery('')}
            onNew={startDraft}
            onShowActive={() => changeSearch({ ...search, archived: undefined })}
          />
        ) : null}
        <DataMore
          hasMore={entries.hasNextPage}
          isLoading={entries.isFetchingNextPage}
          onLoadMore={() => void entries.fetchNextPage()}
        />
      </div>
      <div className="flex h-8 shrink-0 items-center gap-3 border-t px-3 text-xs text-muted-foreground">
        {draft.missing.length > 0 ? (
          <span className="truncate text-foreground">
            {m.data_model_draft_missing({ fields: new Intl.ListFormat(getLocale(), { type: 'conjunction' }).format(draft.missing.map(dataModelFieldName)) })}
          </span>
        ) : null}
        {draft.missing.length === 0 && entries.isSuccess ? (
          <span className="truncate tabular-nums">{m.data_model_count({ count: count ?? loaded.length })}</span>
        ) : null}
        <span className="flex-1" />
        <span className="shrink-0 max-lg:hidden">{m.data_model_keys_hint()}</span>
      </div>
    </div>
  );
}
