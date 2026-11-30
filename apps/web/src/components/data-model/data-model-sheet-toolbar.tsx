import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@repo/ui/input-group';
import { Link } from '@tanstack/react-router';
import IconArchive from '~icons/lucide/archive';
import IconChevronDown from '~icons/lucide/chevron-down';
import IconPlus from '~icons/lucide/plus';
import IconSearch from '~icons/lucide/search';
import IconSettings from '~icons/lucide/settings-2';
import IconTrash from '~icons/lucide/trash-2';
import IconX from '~icons/lucide/x';
import { DataModelIconTable } from './data-model-icon';
import type { DataSheetSearch, DataTableDetail } from '@repo/contracts/universal';

interface DataModelSheetToolbarProps {
  table: DataTableDetail
  search: DataSheetSearch
  query: string
  onSearch: (search: DataSheetSearch) => void
  onQuery: (query: string) => void
  onNew: () => void
}

export function DataModelSheetToolbar({ table, search, query, onSearch, onQuery, onNew }: DataModelSheetToolbarProps) {
  const isArchived = search.archived === true;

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
          <DataModelIconTable className="size-4 shrink-0 text-muted-foreground" icon={table.icon} />
          <span className="truncate text-sm font-semibold text-foreground">{table.plural_label}</span>
          <IconChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          arrow={false}
          className="w-52"
        >
          <DropdownMenuItem
            render={(
              <Link
                search
                params={{ tableKey: table.table_key }}
                to="/data-model/$tableKey/settings"
              />
            )}
          >
            <IconSettings />
            {m.data_model_table_settings()}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            render={(
              <Link
                search
                params={{ tableKey: table.table_key }}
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
