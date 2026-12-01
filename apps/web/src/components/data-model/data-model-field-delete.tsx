import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { useMutation, useQuery } from '@tanstack/react-query';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelFieldRemove, dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelFieldName } from '@/services/data-model/data-model.utils';

interface DataModelFieldDeleteProps {
  tableKey: string
  fieldKey: string
  onOpenChange: (isOpen: boolean) => void
}

export function DataModelFieldDelete({ tableKey, fieldKey, onOpenChange }: DataModelFieldDeleteProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const field = schema.data?.tables.find((item) => item.table === tableKey)?.fields.find((candidate) => candidate.field === fieldKey);

  const remove = useMutation({
    mutationFn: dataModelFieldRemove,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onSuccess: () => onOpenChange(false),
  });

  return (
    <ConfirmationDialog
      canConfirm={field !== undefined && field.schema?.is_primary_key !== true}
      confirmLabel={m.data_model_field_delete()}
      details={(
        <>
          {schema.isError ? (
            <DataProblem
              error={schema.error}
              failed={m.data_model_table_load_failed()}
              variant="inline"
            />
          ) : null}
          {remove.isError ? (
            <DataProblem
              error={remove.error}
              failed={m.data_model_field_delete_failed()}
              variant="inline"
            />
          ) : null}
        </>
      )}
      pending={remove.isPending}
      size="md"
      title={m.data_model_field_delete_title({ field: field ? dataModelFieldName(field) : fieldKey })}
      variant="destructive"
      onConfirm={() => remove.mutate({ tableKey, fieldKey })}
      onOpenChange={onOpenChange}
    >
      {field?.relation ? m.data_model_field_delete_relation() : m.data_model_field_delete_description()}
    </ConfirmationDialog>
  );
}
