import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { TableCell, TableRow } from '@repo/ui/table';
import { match } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelProblem } from '@/services/data-model/data-model.utils';
import IconArchive from '~icons/lucide/archive';
import IconArchiveRestore from '~icons/lucide/archive-restore';
import IconEllipsis from '~icons/lucide/ellipsis';
import IconPanelRight from '~icons/lucide/panel-right';
import IconAlert from '~icons/lucide/triangle-alert';
import IconX from '~icons/lucide/x';
import IconSpinner from '~icons/svg-spinners/90-ring-with-bg';
import { DataModelCell } from './data-model-cell';
import { DataModelRecordLink } from './data-model-record-link';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataTableDetail } from '@repo/contracts/universal';

interface DataModelSheetRowProps {
  table: DataTableDetail
  entry: DataEntry
  activeColumn: string | null
  idPrefix: string
  failures: DataModelTypes.DataModelEntryFailure[]
  editing: DataModelTypes.DataModelCellEditing | null
  isReadOnly: boolean
  isSaving: boolean
  isOpen: boolean
  onDone: (step?: DataModelTypes.DataModelCellStep) => void
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
  onArchive: () => void
  onRestore: () => void
  onDiscard: () => void
  onRetry: (failure: DataModelTypes.DataModelEntryFailure) => void
}

export function DataModelSheetRow({
  table,
  entry,
  activeColumn,
  idPrefix,
  failures,
  editing,
  isReadOnly,
  isSaving,
  isOpen,
  ...actions
}: DataModelSheetRowProps) {
  const columns = [null, ...table.fields];

  const state = match({ entry, isSaving })
    .with({ isSaving: true }, () => 'saving' as const)
    .with({ entry: { id: DATA_MODEL.draftId } }, () => 'draft' as const)
    .with({ entry: { deleted_at: null } }, () => 'active' as const)
    .otherwise(() => 'archived' as const);

  return (
    <TableRow selected={isOpen}>
      <TableCell pinned className="left-0">
        <div className="flex h-8 items-center justify-center">
          {match(state)
            .with('saving', () => <IconSpinner aria-label={m.data_model_entry_saving()} className="size-3.5 text-muted-foreground" />)
            .with('draft', () => (
              <Button
                aria-label={m.data_model_entry_discard()}
                size="icon-xs"
                tabIndex={-1}
                title={m.data_model_entry_discard()}
                variant="quiet"
                onClick={actions.onDiscard}
                onMouseDown={(event) => event.preventDefault()}
              >
                <IconX />
              </Button>
            ))
            .otherwise((kind) => (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={(
                    <Button
                      aria-label={m.data_model_entry_actions({ name: entry.name })}
                      size="icon-xs"
                      tabIndex={-1}
                      variant="quiet"
                    />
                  )}
                >
                  <IconEllipsis />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  arrow={false}
                  className="w-44"
                >
                  {kind === 'archived' ? (
                    <DropdownMenuItem onClick={actions.onRestore}>
                      <IconArchiveRestore />
                      {m.data_model_entry_restore()}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onClick={actions.onArchive}>
                      <IconArchive />
                      {m.data_model_entry_archive()}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ))}
        </div>
      </TableCell>
      {columns.map((field) => {
        const column = field?.field_key ?? DATA_MODEL.nameColumn;
        const isActive = activeColumn === column;
        const isEditing = isActive && editing !== null;
        const failure = failures.find((candidate) => candidate.keys.includes(column));

        const problem = failure && m.data_model_cell_failed({
          problem: dataModelProblem({ error: failure.error, failed: m.data_model_record_field_failed({ field: field?.label ?? m.data_model_name() }) }),
        });

        return (
          <TableCell
            className={field ? undefined : 'left-10'}
            id={`${idPrefix}-${column}`}
            key={column}
            pinned={!field}
          >
            <div className="flex min-w-0 items-center">
              <div className="min-w-0 flex-1">
                <DataModelCell
                  entry={entry}
                  field={field}
                  isActive={isActive}
                  isEditing={isEditing}
                  isReadOnly={isReadOnly}
                  seed={isActive ? editing?.seed : undefined}
                  onCommit={actions.onCommit}
                  onDone={actions.onDone}
                />
              </div>
              {failure && !isEditing ? (
                <Button
                  aria-label={problem}
                  className="mr-1 shrink-0"
                  size="icon-xs"
                  tabIndex={-1}
                  title={problem}
                  variant="quiet"
                  onClick={() => actions.onRetry(failure)}
                >
                  <IconAlert />
                </Button>
              ) : null}
              {!field && (state === 'active' || state === 'archived') && !isEditing ? (
                <Button
                  aria-label={m.data_model_record_open({ name: entry.name })}
                  className="mr-1 shrink-0"
                  render={(
                    <DataModelRecordLink
                      entryId={entry.id}
                      tableKey={table.table_key}
                      view="panel"
                    />
                  )}
                  size="icon-xs"
                  tabIndex={-1}
                  title={m.data_model_record_open({ name: entry.name })}
                  variant="quiet"
                >
                  <IconPanelRight />
                </Button>
              ) : null}
            </div>
          </TableCell>
        );
      })}
      <TableCell aria-hidden="true" />
    </TableRow>
  );
}
