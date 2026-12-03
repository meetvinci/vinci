import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { TableCell, TableRow } from '@repo/ui/table';
import { Link } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import { dataModelTitleOf } from '@/services/data-model/data-model-title.utils';
import { dataModelCanEdit, dataModelFieldName } from '@/services/data-model/data-model.utils';
import { dataRequestProblem } from '@/services/data-request/data-request.utils';
import IconArchive from '~icons/lucide/archive';
import IconArchiveRestore from '~icons/lucide/archive-restore';
import IconEllipsis from '~icons/lucide/ellipsis';
import IconPanelRight from '~icons/lucide/panel-right';
import IconTrash from '~icons/lucide/trash-2';
import IconAlert from '~icons/lucide/triangle-alert';
import IconX from '~icons/lucide/x';
import IconSpinner from '~icons/svg-spinners/90-ring-with-bg';
import { DataModelCell } from './data-model-cell';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField, DataTable } from '@repo/contracts/universal';

interface DataModelSheetRowProps {
  table: DataTable
  tables: DataTable[]
  columns: DataField[]
  entry: DataEntry
  entryKey: string
  activeColumn: string | null
  idPrefix: string
  isOpen: boolean
  failures: DataModelTypes.DataModelEntryFailure[]
  editing: DataModelTypes.DataModelCellEditing | null
  state: 'draft' | 'saving' | 'active' | 'archived' | 'locked'
  canArchive: boolean
  onDone: (step?: DataModelTypes.DataModelCellStep) => void
  onCommit: DataModelTypes.DataModelCommit
  onArchive: () => void
  onUnarchive: () => void
  onDiscard: () => void
  onRetry: (failure: DataModelTypes.DataModelEntryFailure) => void
}

export function DataModelSheetRow({
  table,
  tables,
  columns,
  entry,
  entryKey,
  activeColumn,
  idPrefix,
  isOpen,
  failures,
  editing,
  state,
  canArchive,
  ...actions
}: DataModelSheetRowProps) {
  const name = dataModelTitleOf({
    table,
    tables,
    entry,
  });

  const isNew = state === 'draft' || state === 'saving';
  const canOpen = state === 'active' || state === 'archived';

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
            .with('locked', () => null)
            .otherwise((kind) => (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={(
                    <Button
                      aria-label={m.data_model_entry_actions({ name })}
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
                  {canArchive && kind === 'archived' ? (
                    <DropdownMenuItem onClick={actions.onUnarchive}>
                      <IconArchiveRestore />
                      {m.data_model_entry_unarchive()}
                    </DropdownMenuItem>
                  ) : null}
                  {canArchive && kind === 'active' ? (
                    <DropdownMenuItem onClick={actions.onArchive}>
                      <IconArchive />
                      {m.data_model_entry_archive()}
                    </DropdownMenuItem>
                  ) : null}
                  {canArchive ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem
                    render={(
                      <Link
                        search
                        params={{ tableKey: table.table, entryKey }}
                        to="/data-model/$tableKey/entries/$entryKey/delete"
                      />
                    )}
                  >
                    <IconTrash />
                    {m.data_model_entry_delete()}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ))}
        </div>
      </TableCell>
      {columns.map((field, index) => {
        const isActive = activeColumn === field.field;
        const isEditing = isActive && editing !== null;
        const failure = failures.find((candidate) => candidate.column === field.field);

        const problem = failure && m.data_model_cell_failed({
          problem: dataRequestProblem({ error: failure.error, failed: m.data_model_entry_save_failed({ field: dataModelFieldName(field) }) }),
        });

        return (
          <TableCell
            className={index === 0 ? 'left-10' : undefined}
            id={`${idPrefix}-${field.field}`}
            key={field.field}
            pinned={index === 0}
          >
            <div className="flex min-w-0 items-center">
              <div className="min-w-0 flex-1">
                <DataModelCell
                  entry={entry}
                  entryKey={entryKey}
                  field={field}
                  isActive={isActive}
                  isEditing={isEditing}
                  isReadOnly={state === 'saving' || !dataModelCanEdit(field, isNew)}
                  seed={isActive ? editing?.seed : undefined}
                  onCommit={actions.onCommit}
                  onDone={actions.onDone}
                />
              </div>
              {index === 0 && canOpen && !isEditing ? (
                <Button
                  aria-label={m.data_model_record_open({ name })}
                  className="mr-1 shrink-0"
                  render={(
                    <Link
                      search
                      params={{ tableKey: table.table, entryKey }}
                      to="/data-model/$tableKey/entries/$entryKey"
                    />
                  )}
                  size="icon-xs"
                  tabIndex={-1}
                  title={m.data_model_record_open({ name })}
                  variant="quiet"
                >
                  <IconPanelRight />
                </Button>
              ) : null}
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
            </div>
          </TableCell>
        );
      })}
      <TableCell aria-hidden="true" />
    </TableRow>
  );
}
