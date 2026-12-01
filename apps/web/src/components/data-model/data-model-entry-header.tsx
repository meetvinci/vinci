import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Link } from '@tanstack/react-router';
import { useDataModelEntryArchive } from '@/hooks/use-data-model-entry-archive';
import { dataModelIsArchived, dataModelTableName } from '@/services/data-model/data-model.utils';
import IconArchive from '~icons/lucide/archive';
import IconArchiveRestore from '~icons/lucide/archive-restore';
import IconArrowLeft from '~icons/lucide/arrow-left';
import IconMaximize from '~icons/lucide/maximize-2';
import IconPanelRight from '~icons/lucide/panel-right';
import IconTrash from '~icons/lucide/trash-2';
import IconX from '~icons/lucide/x';
import { DataModelEntryLink } from './data-model-entry-link';
import { DataModelIconTable } from './data-model-icon';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataTable } from '@repo/contracts/universal';

interface DataModelEntryHeaderProps {
  tableKey: string
  entryKey: string
  table: DataTable | undefined
  entry: DataEntry | undefined
  view: DataModelTypes.DataModelEntryView
}

export function DataModelEntryHeader({ tableKey, entryKey, table, entry, view }: DataModelEntryHeaderProps) {
  const plural = table ? dataModelTableName({ table, isPlural: true }) : m.data_model_title();

  return (
    <div className="flex h-11 shrink-0 items-center gap-1 border-b pr-2 pl-3">
      {view === 'page' ? (
        <Button
          aria-label={m.data_model_record_back({ table: plural })}
          className="-ml-1.5 max-w-56 min-w-0"
          render={(
            <Link
              search
              params={{ tableKey }}
              to="/data-model/$tableKey"
            />
          )}
          size="sm"
          title={m.data_model_record_back({ table: plural })}
          variant="ghost"
        >
          <IconArrowLeft className="size-4 text-muted-foreground" />
          <span className="truncate text-foreground">{plural}</span>
        </Button>
      ) : (
        <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
          <DataModelIconTable className="size-4 shrink-0 text-muted-foreground" icon={table?.meta?.icon ?? null} />
          <span className="truncate">{plural}</span>
        </span>
      )}
      <span className="flex-1" />
      {entry && table ? (
        <>
          <Button
            aria-label={view === 'page' ? m.data_model_record_collapse() : m.data_model_record_expand()}
            render={(
              <DataModelEntryLink
                entryKey={entryKey}
                tableKey={tableKey}
                view={view === 'page' ? 'panel' : 'page'}
              />
            )}
            size="icon-xs"
            title={view === 'page' ? m.data_model_record_collapse() : m.data_model_record_expand()}
            variant="quiet"
          >
            {view === 'page' ? <IconPanelRight /> : <IconMaximize />}
          </Button>
          <DataModelEntryHeaderArchive entry={entry} table={table} />
          <Button
            aria-label={m.data_model_entry_delete()}
            render={(
              <Link
                search
                params={{ tableKey, entryKey }}
                to="/data-model/$tableKey/entries/$entryKey/delete"
              />
            )}
            size="icon-xs"
            title={m.data_model_entry_delete()}
            variant="quiet"
          >
            <IconTrash />
          </Button>
        </>
      ) : null}
      {view === 'panel' ? (
        <Button
          aria-label={m.ui_close()}
          render={(
            <Link
              search
              params={{ tableKey }}
              to="/data-model/$tableKey"
            />
          )}
          size="icon-xs"
          title={m.ui_close()}
          variant="quiet"
        >
          <IconX />
        </Button>
      ) : null}
    </div>
  );
}

interface DataModelEntryHeaderArchiveProps {
  table: DataTable
  entry: DataEntry
}

function DataModelEntryHeaderArchive({ table, entry }: DataModelEntryHeaderArchiveProps) {
  const { canArchive, archive, unarchive } = useDataModelEntryArchive(table);

  if (!canArchive) {
    return null;
  }

  if (dataModelIsArchived({ table, entry })) {
    return (
      <Button
        size="xs"
        variant="outline"
        onClick={() => unarchive(entry)}
      >
        <IconArchiveRestore />
        {m.data_model_entry_unarchive()}
      </Button>
    );
  }

  return (
    <Button
      aria-label={m.data_model_entry_archive()}
      size="icon-xs"
      title={m.data_model_entry_archive()}
      variant="quiet"
      onClick={() => archive(entry)}
    >
      <IconArchive />
    </Button>
  );
}
