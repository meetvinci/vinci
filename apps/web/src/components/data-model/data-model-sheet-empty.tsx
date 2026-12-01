import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { dataModelTableName } from '@/services/data-model/data-model.utils';
import IconPlus from '~icons/lucide/plus';
import type { DataTable } from '@repo/contracts/universal';

interface DataModelSheetEmptyProps {
  table: DataTable
  query: string
  isArchived: boolean
  onClear: () => void
  onShowActive: () => void
  onNew: () => void
}

export function DataModelSheetEmpty({ table, query, isArchived, onClear, onShowActive, onNew }: DataModelSheetEmptyProps) {
  if (query !== '') {
    return (
      <div className="sticky left-0 flex w-fit max-w-xl flex-col items-start gap-2 p-4">
        <p className="text-sm text-foreground">{m.data_model_empty_search({ query })}</p>
        <Button
          size="sm"
          variant="outline"
          onClick={onClear}
        >{m.data_model_search_clear()}</Button>
      </div>
    );
  }

  if (isArchived) {
    return (
      <div className="sticky left-0 flex w-fit max-w-xl flex-col items-start gap-2 p-4">
        <p className="text-sm text-foreground">{m.data_model_empty_archived()}</p>
        <Button
          size="sm"
          variant="outline"
          onClick={onShowActive}
        >{m.data_model_archived_hide()}</Button>
      </div>
    );
  }

  return (
    <div className="sticky left-0 flex w-fit max-w-xl flex-col items-start gap-2 p-4">
      <p className="text-sm text-foreground">{m.data_model_empty_entries({ table: dataModelTableName({ table, isPlural: true }) })}</p>
      <Button size="sm" onClick={onNew}>
        <IconPlus />
        {m.data_model_entry_new()}
      </Button>
    </div>
  );
}
