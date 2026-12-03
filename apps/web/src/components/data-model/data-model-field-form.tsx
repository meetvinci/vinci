import { m } from '@repo/i18n/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@repo/ui/dialog';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { dataModelTableName } from '@/services/data-model/data-model.utils';
import { DataModelFieldEditor } from './data-model-field-editor';

interface DataModelFieldFormProps {
  tableKey: string
  fieldKey?: string
  onOpenChange: (isOpen: boolean) => void
}

export function DataModelFieldForm({ tableKey, fieldKey, onOpenChange }: DataModelFieldFormProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const table = schema.data?.tables.find((item) => item.table === tableKey);
  const field = table?.fields.find((candidate) => candidate.field === fieldKey);
  const tableName = table ? dataModelTableName({ table, isPlural: true }) : tableKey;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{fieldKey ? m.data_model_field_edit() : m.data_model_field_add()}</DialogTitle>
          <DialogDescription>
            {fieldKey ? m.data_model_field_edit_hint() : m.data_model_field_add_hint({ table: tableName })}
          </DialogDescription>
        </DialogHeader>
        {schema.isPending ? <Skeleton className="h-40 w-full" /> : null}
        {schema.isError ? (
          <DataProblem
            error={schema.error}
            failed={m.data_model_table_load_failed()}
            onRetry={() => void schema.refetch()}
          />
        ) : null}
        {schema.isSuccess && (!table || (fieldKey && !field)) ? <p className="text-sm text-foreground">{m.data_model_field_missing()}</p> : null}
        {table && (!fieldKey || field) ? (
          <DataModelFieldEditor
            field={field}
            key={fieldKey}
            table={table}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
