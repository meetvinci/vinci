import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@repo/ui/input-group';
import { toasty } from '@repo/ui/sonner';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { dataModelFieldUpdate } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelFieldName, dataModelHiddenFields, dataModelTableName } from '@/services/data-model/data-model.utils';
import { dataRequestProblem } from '@/services/data-request/data-request.utils';
import IconArchive from '~icons/lucide/archive';
import IconChevronDown from '~icons/lucide/chevron-down';
import IconEye from '~icons/lucide/eye';
import IconPlus from '~icons/lucide/plus';
import IconSearch from '~icons/lucide/search';
import IconSettings from '~icons/lucide/settings-2';
import IconTrash from '~icons/lucide/trash-2';
import IconX from '~icons/lucide/x';
import { DataModelIconTable } from './data-model-icon';
import type { DataSheetSearch, DataTable } from '@repo/contracts/universal';

interface DataModelSheetToolbarProps {
  table: DataTable
  search: DataSheetSearch
  query: string
  onSearch: (search: DataSheetSearch) => void
  onQuery: (query: string) => void
  onNew: () => void
}

export function DataModelSheetToolbar({ table, search, query, onSearch, onQuery, onNew }: DataModelSheetToolbarProps) {
  const isArchived = search.archived === true;
  const hasArchive = Boolean(table.meta?.archive_field);
  const hidden = dataModelHiddenFields(table);

  const show = useMutation({
    mutationFn: dataModelFieldUpdate,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onError: (error) => toasty(dataRequestProblem({ error, failed: m.data_model_field_save_failed() }), '⚠️'),
  });

  return (
    <div className="flex h-11 shrink-0 items-center gap-1.5 border-b pr-3 pl-2">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={(
            <Button
              className="max-w-64 min-w-0"
              size="sm"
              title={m.data_model_table_menu()}
              variant="ghost"
            />
          )}
        >
          <DataModelIconTable className="size-4 shrink-0 text-muted-foreground" icon={table.meta?.icon ?? null} />
          <span className="truncate text-sm font-semibold text-foreground">{dataModelTableName({ table, isPlural: true })}</span>
          <IconChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          arrow={false}
          className="w-56"
        >
          <DropdownMenuItem
            render={(
              <Link
                search
                params={{ tableKey: table.table }}
                to="/data-model/$tableKey/settings"
              />
            )}
          >
            <IconSettings />
            {m.data_model_table_settings()}
          </DropdownMenuItem>
          {hidden.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>{m.data_model_fields_hidden()}</DropdownMenuLabel>
                {hidden.map((field) => (
                  <DropdownMenuItem
                    key={field.field}
                    onClick={() => show.mutate({
                      tableKey: table.table,
                      fieldKey: field.field,
                      meta: { hidden: false },
                    })}
                  >
                    <IconEye />
                    {m.data_model_field_show({ field: dataModelFieldName(field) })}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            render={(
              <Link
                search
                params={{ tableKey: table.table }}
                to="/data-model/$tableKey/delete"
              />
            )}
          >
            <IconTrash />
            {m.data_model_table_delete()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {isArchived ? (
        <span className="flex h-6 shrink-0 items-center gap-1 rounded-md border px-1.5 text-xs font-medium text-foreground">
          <IconArchive aria-hidden="true" className="size-3 text-muted-foreground" />
          {m.data_model_archived()}
        </span>
      ) : null}
      <span className="flex-1" />
      <InputGroup className="h-8 w-56 min-w-24 shrink">
        <InputGroupAddon><IconSearch aria-hidden="true" /></InputGroupAddon>
        <InputGroupInput
          aria-label={m.data_model_search()}
          placeholder={m.data_model_search()}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              onQuery('');
            }
          }}
        />
        {query ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label={m.data_model_search_clear()}
              size="icon-xs"
              onClick={() => onQuery('')}
            ><IconX /></InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      {hasArchive ? (
        <Button
          aria-label={isArchived ? m.data_model_archived_hide() : m.data_model_archived_show()}
          aria-pressed={isArchived}
          size="sm"
          title={isArchived ? m.data_model_archived_hide() : m.data_model_archived_show()}
          variant="outline"
          onClick={() => onSearch({ ...search, archived: isArchived ? undefined : true })}
        >
          <IconArchive />
          <span className="max-lg:hidden">{isArchived ? m.data_model_archived_hide() : m.data_model_archived_show()}</span>
        </Button>
      ) : null}
      {isArchived ? null : (
        <Button
          aria-label={m.data_model_entry_new()}
          size="sm"
          onClick={onNew}
        >
          <IconPlus />
          <span className="max-sm:hidden">{m.data_model_entry_new()}</span>
        </Button>
      )}
    </div>
  );
}
