import { m } from '@repo/i18n/client';
import { getLocale } from '@repo/i18n/runtime';
import { Button } from '@repo/ui/button';
import { Skeleton } from '@repo/ui/skeleton';
import { Table, TableBody, TableCell, TableRow } from '@repo/ui/table';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import { match } from 'ts-pattern';
import { useDataModelEntryArchive } from '@/hooks/use-data-model-entry-archive';
import { useDataModelEntryAttempts } from '@/hooks/use-data-model-entry-attempts';
import { useDataModelEntryDraft } from '@/hooks/use-data-model-entry-draft';
import { useDataModelEntryEdit } from '@/hooks/use-data-model-entry-edit';
import { useDataModelRecordOpen } from '@/hooks/use-data-model-record-open';
import { dataModelSheetQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelEntryFailures, dataModelFieldIsEmpty, dataModelRetryCommit } from '@/services/data-model/data-model.utils';
import IconPlus from '~icons/lucide/plus';
import { DataModelProblem } from './data-model-problem';
import { DataModelSheetHead } from './data-model-sheet-head';
import { DataModelSheetMore } from './data-model-sheet-more';
import { DataModelSheetRow } from './data-model-sheet-row';
import { DataModelSheetToolbar } from './data-model-sheet-toolbar';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataSheetSearch, DataTableDetail } from '@repo/contracts/universal';
import type { KeyboardEvent, MouseEvent } from 'react';

interface DataModelSheetGridProps {
  table: DataTableDetail
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
}

export function DataModelSheetGrid({ table, search, onSearch }: DataModelSheetGridProps) {
  const grid = useRef<HTMLTableElement>(null);
  const closed = useRef<DataModelTypes.DataModelCellRef | null>(null);
  const searching = useRef<ReturnType<typeof setTimeout>>(undefined);
  const gridId = useId();
  const name = search.query ?? '';
  const [query, setQuery] = useState(name);
  const [sent, setSent] = useState(name);
  const [seen, setSeen] = useState(name);
  const [active, setActive] = useState<DataModelTypes.DataModelCellRef | null>(null);
  const [edited, setEdited] = useState<DataModelTypes.DataModelCellEditing | null>(null);
  const isArchived = search.archived === true;
  const open = useDataModelRecordOpen();
  const opened = useParams({ strict: false });
  const list = dataModelSheetQuery({ tableKey: table.table_key, search });

  useEffect(() => () => clearTimeout(searching.current), []);

  if (seen !== name) {
    setSeen(name);

    if (name !== sent) {
      setSent(name);
      setQuery(name);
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
  const edit = useDataModelEntryEdit(table.fields);
  const { archive, restore } = useDataModelEntryArchive();
  const failures = dataModelEntryFailures(useDataModelEntryAttempts());
  const columns = [DATA_MODEL.nameColumn, ...table.fields.map((field) => field.field_key)];

  const focusGrid = () => requestAnimationFrame(() => {
    if (document.activeElement === document.body || grid.current?.contains(document.activeElement)) {
      grid.current?.focus({ preventScroll: true });
    }
  });

  const draft = useDataModelEntryDraft({
    table,
    listKey: list.queryKey,
    onCreated: (entry, step) => {
      if (step === 'down') {
        draft.start();
        setActive({ entryId: DATA_MODEL.draftId, column: DATA_MODEL.nameColumn });
        setEdited({});

        return;
      }

      setActive((current) => (current?.entryId === DATA_MODEL.draftId ? { ...current, entryId: entry.id } : current));
      focusGrid();
    },
  });

  const loaded = [...new Map(entries.data?.pages.flatMap((page) => page.data).map((entry) => [entry.id, entry])).values()];
  const rows = draft.entry ? [...loaded, draft.entry] : loaded;
  const isShown = active !== null && columns.includes(active.column) && rows.some((entry) => entry.id === active.entryId);
  const editing = isShown ? edited : null;
  const fieldsWidth = table.fields.reduce((sum, field) => sum + DATA_MODEL.widths[field.kind], 0);
  const width = DATA_MODEL.gutterWidth + DATA_MODEL.nameWidth + fieldsWidth + DATA_MODEL.addWidth;
  const isLocked = (entry: DataEntry) => isArchived || (entry.id === DATA_MODEL.draftId && draft.isSaving);

  useEffect(() => {
    grid.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active?.entryId, active?.column]);

  function startDraft() {
    if (!draft.entry) {
      draft.start();
    }

    setActive({ entryId: DATA_MODEL.draftId, column: DATA_MODEL.nameColumn });
    setEdited({});
  }

  const move = (rowStep: number, columnStep: number) => {
    const row = rows.at(Math.min(Math.max(rows.findIndex((entry) => entry.id === active?.entryId) + rowStep, 0), rows.length - 1));
    const column = columns.at(Math.min(Math.max(columns.indexOf(active?.column ?? DATA_MODEL.nameColumn) + columnStep, 0), columns.length - 1));

    if (row && column) {
      setActive({ entryId: row.id, column });
      setEdited(null);
    }
  };

  const finish = (entry: DataEntry, step?: DataModelTypes.DataModelCellStep) => {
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

    if (entry.id === DATA_MODEL.draftId) {
      draft.finish(step);
    }
  };

  const commit = (entry: DataEntry, change: DataModelTypes.DataModelEntryCommit) => {
    if (entry.id !== DATA_MODEL.draftId) {
      edit(entry, change);
      return;
    }

    draft.commit(change);

    if (editing === null) {
      draft.save();
    }
  };

  const clear = (entry: DataEntry, column: string) => {
    const field = table.fields.find((candidate) => candidate.field_key === column);

    const isList = match(field)
      .with({ kind: 'multi_select' }, { kind: 'relation', settings: { many: true } }, () => true)
      .otherwise(() => false);

    if (isList) {
      setEdited({});
      return;
    }

    if (!field || field.required || dataModelFieldIsEmpty({ entry, field })) {
      return;
    }

    commit(entry, match(field)
      .with({ kind: 'relation' }, ({ settings }) => ({ patch: { related: { [column]: settings.many ? [] : null } } }))
      .with({ kind: 'boolean' }, () => ({ patch: { values: { [column]: false } } }))
      .otherwise(() => ({ patch: { values: { [column]: null } } })));
  };

  const onClick = (event: MouseEvent<HTMLTableElement>) => {
    const cell = event.target instanceof Element && event.currentTarget.contains(event.target) ? event.target.closest<HTMLElement>('[data-column]') : null;
    const entry = rows.find((row) => row.id === Number(cell?.dataset.entry));
    const column = cell?.dataset.column;

    if (!entry || column === undefined || editing) {
      return;
    }

    const isSame = active?.entryId === entry.id && active.column === column;
    const isClosing = closed.current?.entryId === entry.id && closed.current.column === column;
    const kind = table.fields.find((field) => field.field_key === column)?.kind;
    setActive({ entryId: entry.id, column });
    setEdited(isSame && !isClosing && kind !== 'boolean' && !isLocked(entry) ? {} : null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    const { target, key } = event;

    if (editing || !(target instanceof HTMLElement) || !event.currentTarget.contains(target) || target.closest('thead')) {
      return;
    }

    const entry = rows.find((row) => row.id === active?.entryId);

    if (!active || !entry) {
      const first = rows.at(0);

      if (key === 'ArrowDown' && first) {
        event.preventDefault();
        setActive({ entryId: first.id, column: DATA_MODEL.nameColumn });
      }

      return;
    }

    const kind = table.fields.find((field) => field.field_key === active.column)?.kind;
    const canEdit = !isLocked(entry) && target.closest('button, a') === null;
    const index = columns.indexOf(active.column);

    const handled = match(key)
      .with('ArrowUp', () => move(-1, 0))
      .with('ArrowDown', () => move(1, 0))
      .with('ArrowLeft', () => move(0, -1))
      .with('ArrowRight', () => move(0, 1))
      .with('Escape', () => {
        setActive(null);
        setEdited(null);
      })
      .when(() => key === 'Tab' && (event.shiftKey ? index > 0 : index < columns.length - 1), () => move(0, event.shiftKey ? -1 : 1))
      .when(() => key === ' ' && entry.id !== DATA_MODEL.draftId && target.closest('button, a') === null, () => void open({
        view: 'panel',
        tableKey: table.table_key,
        entryId: entry.id,
      }))
      .when(() => !canEdit, () => false)
      .with('Enter', () => (kind === 'boolean' ? commit(entry, { patch: { values: { [active.column]: entry.values[active.column] !== true } } }) : setEdited({})))
      .with('Backspace', 'Delete', () => clear(entry, active.column))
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
          aria-activedescendant={isShown ? `${gridId}-${String(active.entryId)}-${active.column}` : undefined}
          aria-label={table.plural_label}
          ref={grid}
          role="grid"
          style={{ width }}
          tabIndex={0}
          variant="sheet"
          onClick={onClick}
          onFocus={(event) => {
            const first = rows.at(0);

            if (event.target === event.currentTarget && !active && first) {
              setActive({ entryId: first.id, column: DATA_MODEL.nameColumn });
              setEdited(null);
            }
          }}
          onKeyDown={onKeyDown}
        >
          <colgroup>
            <col style={{ width: DATA_MODEL.gutterWidth }} />
            <col style={{ width: DATA_MODEL.nameWidth }} />
            {table.fields.map((field) => <col key={field.field_key} style={{ width: DATA_MODEL.widths[field.kind] }} />)}
            <col style={{ width: DATA_MODEL.addWidth }} />
          </colgroup>
          <DataModelSheetHead
            search={search}
            table={table}
            onSearch={changeSearch}
          />
          <TableBody>
            {entries.isPending ? Array.from({ length: DATA_MODEL.skeletonRows }, (_, row) => (
              <TableRow key={row}>
                <TableCell aria-hidden="true" />
                {columns.map((column) => <TableCell key={column}><Skeleton className="mx-2 h-3.5 w-2/3" /></TableCell>)}
                <TableCell aria-hidden="true" />
              </TableRow>
            )) : null}
            {rows.map((entry) => (
              <DataModelSheetRow
                activeColumn={active?.entryId === entry.id ? active.column : null}
                editing={editing}
                entry={entry}
                failures={failures.filter((failure) => failure.entry.id === entry.id)}
                idPrefix={`${gridId}-${String(entry.id)}`}
                isOpen={opened.entryId === String(entry.id)}
                isReadOnly={isLocked(entry)}
                isSaving={entry.id === DATA_MODEL.draftId && draft.isSaving}
                key={entry.id}
                table={table}
                onArchive={() => archive(entry)}
                onCommit={(change) => commit(entry, change)}
                onDiscard={draft.discard}
                onDone={(step) => finish(entry, step)}
                onRestore={() => restore(entry)}
                onRetry={(failure) => edit(entry, dataModelRetryCommit({ current: entry, failure }))}
              />
            ))}
            {entries.isSuccess && !isArchived && !draft.entry && loaded.length > 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length + 2}>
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
          <DataModelProblem
            error={entries.error}
            failed={m.data_model_entries_load_failed()}
            onRetry={() => void entries.refetch()}
          />
        ) : null}
        {entries.isSuccess && rows.length === 0 ? (
          <div className="sticky left-0 flex w-fit max-w-xl flex-col items-start gap-2 p-4">
            {match({ name, isArchived })
              .when(() => name !== '', () => (
                <>
                  <p className="text-sm text-foreground">{m.data_model_empty_search({ query: name })}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => changeQuery('')}
                  >{m.data_model_search_clear()}</Button>
                </>
              ))
              .with({ isArchived: true }, () => (
                <>
                  <p className="text-sm text-foreground">{m.data_model_empty_archived()}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => changeSearch({ ...search, archived: undefined })}
                  >{m.data_model_archived_hide()}</Button>
                </>
              ))
              .otherwise(() => (
                <>
                  <p className="text-sm text-foreground">{m.data_model_empty_entries({ table: table.plural_label })}</p>
                  <Button size="sm" onClick={startDraft}>
                    <IconPlus />
                    {m.data_model_entry_new()}
                  </Button>
                </>
              ))}
          </div>
        ) : null}
        <DataModelSheetMore
          hasMore={entries.hasNextPage}
          isLoading={entries.isFetchingNextPage}
          onLoadMore={() => void entries.fetchNextPage()}
        />
      </div>
      <div className="flex h-8 shrink-0 items-center gap-3 border-t px-3 text-xs text-muted-foreground">
        {draft.missing.length > 0 ? (
          <span className="truncate text-foreground">
            {m.data_model_draft_missing({ fields: new Intl.ListFormat(getLocale(), { type: 'conjunction' }).format(draft.missing.map((field) => field.label)) })}
          </span>
        ) : null}
        {draft.missing.length === 0 && entries.isSuccess ? (
          <span className="truncate tabular-nums">
            {entries.hasNextPage ? m.data_model_count_more({ count: loaded.length }) : m.data_model_count({ count: loaded.length })}
          </span>
        ) : null}
        <span className="flex-1" />
        <span className="shrink-0 max-lg:hidden">{m.data_model_keys_hint()}</span>
      </div>
    </div>
  );
}
