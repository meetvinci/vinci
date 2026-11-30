import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { dataModelEntriesQuery, dataModelSchemaQuery, dataModelTableRemove } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelRelationFields } from '@/services/data-model/data-model.utils';
import { DataModelProblem } from './data-model-problem';

interface DataModelTableDeleteProps {
  tableKey: string
  onOpenChange: (isOpen: boolean) => void
  onDeleted: () => Promise<void>
}

export function DataModelTableDelete({ tableKey, onOpenChange, onDeleted }: DataModelTableDeleteProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const entries = useInfiniteQuery(dataModelEntriesQuery({ tableKey, state: 'all' }));
  const table = schema.data?.find((item) => item.table_key === tableKey);
  const hasEntries = (entries.data?.pages[0]?.data.length ?? 0) > 0;

  const incoming = schema.data?.flatMap((other) => (other.table_key === tableKey ? [] : dataModelRelationFields(other.fields)
    .filter((field) => field.settings.target_table_key === tableKey)
    .map((field) => ({ field, other })))) ?? [];

  const remove = useMutation({
    mutationFn: dataModelTableRemove,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onSuccess: onDeleted,
  });

  const loadError = schema.error ?? entries.error;
  const canDelete = schema.isSuccess && entries.isSuccess && !hasEntries;

  return (
    <ConfirmationDialog
      canConfirm={canDelete}
      confirmLabel={m.data_model_table_delete()}
      details={(
        <>
          {!hasEntries && incoming.length > 0 ? (
            <ul className="flex flex-col gap-1 rounded-md border px-3 py-2 text-left text-xs text-foreground">
              {incoming.map(({ field, other }) => <li key={`${other.table_key}.${field.field_key}`}>{m.data_model_table_delete_field({ field: field.label, table: other.plural_label })}</li>)}
            </ul>
          ) : null}
          {loadError ? (
            <DataModelProblem
              error={loadError}
              failed={m.data_model_table_load_failed()}
              variant="inline"
            />
          ) : null}
          {remove.isError ? (
            <DataModelProblem
              error={remove.error}
              failed={m.data_model_table_delete_failed()}
              variant="inline"
            />
          ) : null}
        </>
      )}
      pending={remove.isPending}
      size="md"
      title={m.data_model_table_delete_title({ table: table?.plural_label ?? tableKey })}
      variant="destructive"
      onConfirm={() => remove.mutate({
        tableKey,
        fields: incoming.map(({ field }) => ({ tableKey: field.table_key, fieldKey: field.field_key })),
        idempotencyKey: crypto.randomUUID(),
      })}
      onOpenChange={onOpenChange}
    >
      {hasEntries ? m.data_model_table_delete_blocked() : m.data_model_table_delete_description()}
    </ConfirmationDialog>
  );
}
