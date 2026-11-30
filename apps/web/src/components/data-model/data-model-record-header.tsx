import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Link } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import { useDataModelEntryArchive } from '@/hooks/use-data-model-entry-archive';
import IconArchive from '~icons/lucide/archive';
import IconArchiveRestore from '~icons/lucide/archive-restore';
import IconArrowLeft from '~icons/lucide/arrow-left';
import IconCheck from '~icons/lucide/check';
import IconMaximize from '~icons/lucide/maximize-2';
import IconPanelRight from '~icons/lucide/panel-right';
import IconAlert from '~icons/lucide/triangle-alert';
import IconX from '~icons/lucide/x';
import IconSpinner from '~icons/svg-spinners/90-ring-with-bg';
import { DataModelIconTable } from './data-model-icon';
import { DataModelRecordLink } from './data-model-record-link';
import { DataModelRecordSteps } from './data-model-record-steps';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataSheetSearch, DataTableDetail } from '@repo/contracts/universal';

interface DataModelRecordHeaderProps {
  tableKey: string
  table: DataTableDetail | undefined
  entry: DataEntry | undefined
  search: DataSheetSearch
  view: DataModelTypes.DataModelRecordView
  status: DataModelTypes.DataModelEntryStatus
  failed: number
}

export function DataModelRecordHeader({ tableKey, table, entry, search, view, status, failed }: DataModelRecordHeaderProps) {
  const { archive, restore } = useDataModelEntryArchive();
  const plural = table?.plural_label ?? m.data_model_title();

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
          <DataModelIconTable className="size-4 shrink-0 text-muted-foreground" icon={table?.icon ?? null} />
          <span className="truncate">{table?.label}</span>
        </span>
      )}
      <span className="flex-1" />
      <output aria-live="polite" className="flex shrink-0 items-center gap-1 px-1 text-xs text-muted-foreground">
        {match(status)
          .with('saving', () => (
            <>
              <IconSpinner aria-hidden="true" className="size-3" />
              {m.data_model_entry_saving()}
            </>
          ))
          .with('saved', () => (
            <>
              <IconCheck aria-hidden="true" className="size-3" />
              {m.data_model_record_saved()}
            </>
          ))
          .with('failed', () => (
            <span className="flex items-center gap-1 text-foreground">
              <IconAlert aria-hidden="true" className="size-3 text-muted-foreground" />
              {m.data_model_record_unsaved({ count: failed })}
            </span>
          ))
          .with('idle', () => null)
          .exhaustive()}
      </output>
      {entry ? (
        <>
          <DataModelRecordSteps
            entryId={entry.id}
            search={search}
            tableKey={tableKey}
            view={view}
          />
          <Button
            aria-label={view === 'page' ? m.data_model_record_collapse() : m.data_model_record_expand()}
            render={(
              <DataModelRecordLink
                entryId={entry.id}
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
          {entry.deleted_at === null ? (
            <Button
              aria-label={m.data_model_entry_archive()}
              size="icon-xs"
              title={m.data_model_entry_archive()}
              variant="quiet"
              onClick={() => archive(entry)}
            >
              <IconArchive />
            </Button>
          ) : (
            <Button
              size="xs"
              variant="outline"
              onClick={() => restore(entry)}
            >
              <IconArchiveRestore />
              {m.data_model_entry_restore()}
            </Button>
          )}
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
