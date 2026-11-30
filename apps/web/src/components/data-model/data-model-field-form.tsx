import { m } from '@repo/i18n/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@repo/ui/dialog';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { dataModelTableQuery } from '@/services/data-model/data-model.client';
import { DataModelFieldEditor } from './data-model-field-editor';
import { DataModelProblem } from './data-model-problem';

interface DataModelFieldFormProps {
  tableKey: string
  fieldKey?: string
  onOpenChange: (isOpen: boolean) => void
}

export function DataModelFieldForm({ tableKey, fieldKey, onOpenChange }: DataModelFieldFormProps) {
  const table = useQuery(dataModelTableQuery({ tableKey }));
  const field = table.data?.fields.find((candidate) => candidate.field_key === fieldKey);

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{fieldKey ? m.data_model_field_edit() : m.data_model_field_add()}</DialogTitle>
          <DialogDescription>
            {fieldKey ? m.data_model_field_edit_hint() : m.data_model_field_add_hint({ table: table.data?.plural_label ?? tableKey })}
          </DialogDescription>
        </DialogHeader>
        {table.isPending ? <Skeleton className="h-40 w-full" /> : null}
        {table.isError ? (
          <DataModelProblem
            error={table.error}
            failed={m.data_model_table_load_failed()}
            onRetry={() => void table.refetch()}
          />
        ) : null}
        {table.isSuccess && fieldKey && !field ? <p className="text-sm text-foreground">{m.data_model_field_missing()}</p> : null}
        {table.isSuccess && (!fieldKey || field) ? (
          <DataModelFieldEditor
            field={field}
            key={fieldKey}
            table={table.data}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
