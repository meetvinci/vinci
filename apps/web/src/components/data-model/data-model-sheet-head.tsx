import { m } from '@repo/i18n/client';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { toasty } from '@repo/ui/sonner';
import { TableHead, TableHeadButton, TableHeader, TableRow } from '@repo/ui/table';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import { dataModelFieldsReorder, dataModelFieldUpdate } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelFieldName, dataModelFields, dataModelKind, dataModelLabelKind, dataModelSwapped } from '@/services/data-model/data-model.utils';
import { dataRequestProblem } from '@/services/data-request/data-request.utils';
import IconArrowDown from '~icons/lucide/arrow-down';
import IconArrowLeft from '~icons/lucide/arrow-left';
import IconArrowRight from '~icons/lucide/arrow-right';
import IconArrowUp from '~icons/lucide/arrow-up';
import IconChevronDown from '~icons/lucide/chevron-down';
import IconEyeOff from '~icons/lucide/eye-off';
import IconPencil from '~icons/lucide/pencil';
import IconPlus from '~icons/lucide/plus';
import IconTrash from '~icons/lucide/trash-2';
import IconX from '~icons/lucide/x';
import { DataModelFieldLink } from './data-model-field-link';
import { DataModelIconKind } from './data-model-icon';
import type { DataModelKind } from '@/types/data-model.types';
import type { DataField, DataSheetSearch, DataTable } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelSheetHeadProps {
  table: DataTable
  columns: DataField[]
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
}

export function DataModelSheetHead({ table, columns, search, onSearch }: DataModelSheetHeadProps) {
  const meta = { invalidates: [[...DATA_MODEL.queryKey]] };
  const onError = (failed: string) => (error: Error) => toasty(dataRequestProblem({ error, failed }), '⚠️');

  const reorder = useMutation({
    mutationFn: dataModelFieldsReorder,
    meta,
    onError: onError(m.data_model_field_move_failed()),
  });

  const hide = useMutation({
    mutationFn: dataModelFieldUpdate,
    meta,
    onError: onError(m.data_model_field_save_failed()),
  });

  const order = dataModelFields(table).map((field) => field.field);

  const sorted = (column: string) => match(search)
    .with({ sort: column, order: 'desc' }, () => 'descending' as const)
    .with({ sort: column }, () => 'ascending' as const)
    .otherwise(() => undefined);

  const swap = (field: DataField, other: DataField | undefined) => other && reorder.mutate({
    tableKey: table.table,
    fieldKeys: dataModelSwapped({
      items: order,
      index: order.indexOf(field.field),
      other: order.indexOf(other.field),
    }),
  });

  return (
    <TableHeader>
      <TableRow>
        <TableHead pinned className="left-0"><span className="sr-only">{m.data_model_actions()}</span></TableHead>
        {columns.map((field, index) => (
          <TableHead
            aria-sort={sorted(field.field)}
            className={index === 0 ? 'left-10' : undefined}
            key={field.field}
            pinned={index === 0}
          >
            <DropdownMenu>
              <DataModelSheetHeadTrigger
                column={field.field}
                search={search}
                title={dataModelLabelKind(dataModelKind(field))}
              >
                <DataModelIconKind className="size-3.5 text-muted-foreground" kind={dataModelKind(field)} />
                <span className="min-w-0 flex-1 truncate">{dataModelFieldName(field)}</span>
              </DataModelSheetHeadTrigger>
              <DropdownMenuContent
                align="start"
                arrow={false}
                className="w-56"
              >
                <DropdownMenuItem render={<DataModelFieldLink fieldKey={field.field} tableKey={table.table} />}>
                  <IconPencil />
                  {m.data_model_field_edit()}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {field.schema && !field.relation ? (
                  <>
                    <DataModelSheetHeadSort
                      column={field.field}
                      kind={dataModelKind(field)}
                      search={search}
                      onSearch={onSearch}
                    />
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                <DropdownMenuItem disabled={index === 0 || reorder.isPending} onClick={() => swap(field, columns[index - 1])}>
                  <IconArrowLeft />
                  {m.data_model_field_move_left()}
                </DropdownMenuItem>
                <DropdownMenuItem disabled={index === columns.length - 1 || reorder.isPending} onClick={() => swap(field, columns[index + 1])}>
                  <IconArrowRight />
                  {m.data_model_field_move_right()}
                </DropdownMenuItem>
                {field.schema?.is_primary_key === true ? null : (
                  <>
                    <DropdownMenuItem
                      onClick={() => hide.mutate({
                        tableKey: table.table,
                        fieldKey: field.field,
                        meta: { hidden: true },
                      })}
                    >
                      <IconEyeOff />
                      {m.data_model_field_hide()}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      render={(
                        <Link
                          search
                          params={{ tableKey: table.table, fieldKey: field.field }}
                          to="/data-model/$tableKey/fields/$fieldKey/delete"
                        />
                      )}
                    >
                      <IconTrash />
                      {m.data_model_field_delete()}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </TableHead>
        ))}
        <TableHead>
          <TableHeadButton render={<DataModelFieldLink tableKey={table.table} />} variant="quiet">
            <IconPlus aria-hidden="true" className="size-3.5" />
            {m.data_model_field_add()}
          </TableHeadButton>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

interface DataModelSheetHeadTriggerProps {
  column: string
  search: DataSheetSearch
  title?: string
  children: ReactNode
}

function DataModelSheetHeadTrigger({ column, search, title, children }: DataModelSheetHeadTriggerProps) {
  const isSorted = search.sort === column;

  return (
    <DropdownMenuTrigger render={<TableHeadButton title={title} />}>
      {children}
      {isSorted && search.order !== 'desc' ? <IconArrowUp aria-label={m.data_model_sorted_asc()} className="size-3 text-foreground" /> : null}
      {isSorted && search.order === 'desc' ? <IconArrowDown aria-label={m.data_model_sorted_desc()} className="size-3 text-foreground" /> : null}
      <IconChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground" />
    </DropdownMenuTrigger>
  );
}

interface DataModelSheetHeadSortProps {
  column: string
  kind: DataModelKind
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
}

function DataModelSheetHeadSort({ column, kind, search, onSearch }: DataModelSheetHeadSortProps) {
  const labels = match(kind)
    .with('integer', 'decimal', 'boolean', () => ({ asc: m.data_model_sort_smallest(), desc: m.data_model_sort_largest() }))
    .with('date', 'datetime', () => ({ asc: m.data_model_sort_earliest(), desc: m.data_model_sort_latest() }))
    .otherwise(() => ({ asc: m.data_model_sort_az(), desc: m.data_model_sort_za() }));

  return (
    <>
      <DropdownMenuItem
        onClick={() => onSearch({
          ...search,
          sort: column,
          order: 'asc',
        })}
      >
        <IconArrowUp />
        {labels.asc}
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => onSearch({
          ...search,
          sort: column,
          order: 'desc',
        })}
      >
        <IconArrowDown />
        {labels.desc}
      </DropdownMenuItem>
      {search.sort === column ? (
        <DropdownMenuItem
          onClick={() => onSearch({
            ...search,
            sort: undefined,
            order: undefined,
          })}
        >
          <IconX />
          {m.data_model_sort_clear()}
        </DropdownMenuItem>
      ) : null}
    </>
  );
}
