import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { useMutation, useQuery } from '@tanstack/react-query';
import { match } from 'ts-pattern';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelRelationInfo } from '@/services/data-model/data-model-relation.utils';
import { dataModelFieldRemove, dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelFieldName, dataModelTableName } from '@/services/data-model/data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';

interface DataModelFieldDeleteProps {
  tableKey: string
  fieldKey: string
  onOpenChange: (isOpen: boolean) => void
}

export function DataModelFieldDelete({ tableKey, fieldKey, onOpenChange }: DataModelFieldDeleteProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const field = schema.data?.tables.find((item) => item.table === tableKey)?.fields.find((candidate) => candidate.field === fieldKey);

  const info = field ? dataModelRelationInfo({
    field,
    tables: schema.data?.tables ?? [],
    relations: schema.data?.relations ?? [],
  }) : undefined;

  const deleted = (relation: DataModelTypes.DataModelRelationInfo) => {
    const names = { field: relation.settings.reverseName, table: dataModelTableName({ table: relation.table, isPlural: true }) };

    return match(relation)
      .with({ kind: 'list' }, () => m.data_model_field_delete_list(names))
      .with({ kind: 'many', settings: { hasReverse: true } }, () => m.data_model_field_delete_many_reverse(names))
      .with({ kind: 'many' }, () => m.data_model_field_delete_many())
      .with({ settings: { hasReverse: true } }, () => m.data_model_field_delete_link_reverse(names))
      .otherwise(() => m.data_model_field_delete_link());
  };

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
      {info ? deleted(info) : m.data_model_field_delete_description()}
    </ConfirmationDialog>
  );
}
