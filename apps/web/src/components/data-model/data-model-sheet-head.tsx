import { m } from '@repo/i18n/client';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { toasty } from '@repo/ui/sonner';
import { TableHead, TableHeadButton, TableHeader, TableRow } from '@repo/ui/table';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import { dataModelFieldsReorder, dataModelTableQuery } from '@/services/data-model/data-model.client';
import { dataModelLabelKind, dataModelProblem, dataModelSwapped } from '@/services/data-model/data-model.utils';
import IconArrowDown from '~icons/lucide/arrow-down';
import IconArrowLeft from '~icons/lucide/arrow-left';
import IconArrowRight from '~icons/lucide/arrow-right';
import IconArrowUp from '~icons/lucide/arrow-up';
import IconChevronDown from '~icons/lucide/chevron-down';
import IconPencil from '~icons/lucide/pencil';
import IconPlus from '~icons/lucide/plus';
import IconTrash from '~icons/lucide/trash-2';
import IconText from '~icons/lucide/type';
import IconX from '~icons/lucide/x';
import { DataModelFieldLink } from './data-model-field-link';
import { DataModelIconKind } from './data-model-icon';
import type { DataModelKind } from '@/types/data-model.types';
import type { DataSheetSearch, DataTableDetail } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelSheetHeadProps {
  table: DataTableDetail
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
}

export function DataModelSheetHead({ table, search, onSearch }: DataModelSheetHeadProps) {
  const queryClient = useQueryClient();
  const keys = table.fields.map((field) => field.field_key);
  const { queryKey } = dataModelTableQuery({ tableKey: table.table_key });

  const reorder = useMutation({
    mutationFn: dataModelFieldsReorder,
    onSuccess: (fields) => queryClient.setQueryData(queryKey, (current) => current && { ...current, fields }),
    onError: (error) => {
      toasty(dataModelProblem({ error, failed: m.data_model_field_move_failed() }), '⚠️');

      return queryClient.invalidateQueries({ queryKey });
    },
  });

  const sorted = (column: string) => match(search)
    .with({ sort: column, order: 'desc' }, () => 'descending' as const)
    .with({ sort: column }, () => 'ascending' as const)
    .otherwise(() => undefined);

  const swap = (index: number, other: number) => reorder.mutate({ tableKey: table.table_key,
    fieldKeys: dataModelSwapped({
      items: keys,
      index,
      other,
    }) });

  return (
    <TableHeader>
      <TableRow>
        <TableHead pinned className="left-0"><span className="sr-only">{m.data_model_actions()}</span></TableHead>
        <TableHead
          pinned
          aria-sort={sorted('name')}
          className="left-10"
        >
          <DropdownMenu>
            <DataModelSheetHeadTrigger column="name" search={search}>
              <IconText aria-hidden="true" className="size-3.5 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{m.data_model_name()}</span>
            </DataModelSheetHeadTrigger>
            <DropdownMenuContent
              align="start"
              arrow={false}
              className="w-56"
            >
              <DataModelSheetHeadSort
                column="name"
                kind={null}
                search={search}
                onSearch={onSearch}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        </TableHead>
        {table.fields.map((field, index) => (
          <TableHead aria-sort={sorted(field.field_key)} key={field.field_key}>
            <DropdownMenu>
              <DataModelSheetHeadTrigger
                column={field.field_key}
                search={search}
                title={dataModelLabelKind(field.kind)}
              >
                <DataModelIconKind className="size-3.5 text-muted-foreground" kind={field.kind} />
                <span className="min-w-0 flex-1 truncate">{field.label}</span>
              </DataModelSheetHeadTrigger>
              <DropdownMenuContent
                align="start"
                arrow={false}
                className="w-56"
              >
                <DropdownMenuItem render={<DataModelFieldLink fieldKey={field.field_key} tableKey={table.table_key} />}>
                  <IconPencil />
                  {m.data_model_field_edit()}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {field.kind === 'relation' ? null : (
                  <>
                    <DataModelSheetHeadSort
                      column={field.field_key}
                      kind={field.kind}
                      search={search}
                      onSearch={onSearch}
                    />
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem disabled={index === 0 || reorder.isPending} onClick={() => swap(index, index - 1)}>
                  <IconArrowLeft />
                  {m.data_model_field_move_left()}
                </DropdownMenuItem>
                <DropdownMenuItem disabled={index === keys.length - 1 || reorder.isPending} onClick={() => swap(index, index + 1)}>
                  <IconArrowRight />
                  {m.data_model_field_move_right()}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  render={(
                    <Link
                      search
                      params={{ tableKey: table.table_key, fieldKey: field.field_key }}
                      to="/data-model/$tableKey/fields/$fieldKey/delete"
                    />
                  )}
                >
                  <IconTrash />
                  {m.data_model_field_delete()}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </TableHead>
        ))}
        <TableHead>
          <TableHeadButton render={<DataModelFieldLink tableKey={table.table_key} />} variant="quiet">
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
  kind: DataModelKind | null
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
}

function DataModelSheetHeadSort({ column, kind, search, onSearch }: DataModelSheetHeadSortProps) {
  const labels = match(kind)
    .with('number', 'boolean', 'multi_select', () => ({ asc: m.data_model_sort_smallest(), desc: m.data_model_sort_largest() }))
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
