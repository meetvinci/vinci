import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { Button } from '@repo/ui/button';
import { Checkbox } from '@repo/ui/checkbox';
import { Label } from '@repo/ui/label';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { dataModelFieldRemove, dataModelTableQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelReverseField } from '@/services/data-model/data-model.utils';
import { DataModelProblem } from './data-model-problem';

interface DataModelFieldDeleteProps {
  tableKey: string
  fieldKey: string
  onOpenChange: (isOpen: boolean) => void
}

export function DataModelFieldDelete({ tableKey, fieldKey, onOpenChange }: DataModelFieldDeleteProps) {
  const id = useId();
  const [isPairKept, setIsPairKept] = useState(false);
  const table = useQuery(dataModelTableQuery({ tableKey }));
  const field = table.data?.fields.find((candidate) => candidate.field_key === fieldKey);
  const relation = field?.kind === 'relation' ? field : undefined;
  const target = useQuery({ ...dataModelTableQuery({ tableKey: relation?.settings.target_table_key ?? tableKey }), enabled: relation !== undefined });
  const pair = relation && dataModelReverseField({ field: relation, target: target.data });
  const isReady = field !== undefined && (!relation || target.isSuccess);

  const remove = useMutation({
    mutationFn: dataModelFieldRemove,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onSuccess: () => onOpenChange(false),
  });

  return (
    <ConfirmationDialog
      canConfirm={isReady}
      confirmLabel={m.data_model_field_delete()}
      details={(
        <>
          {pair && target.data ? (
            <div className="flex items-center gap-2">
              <Checkbox
                checked={!isPairKept}
                id={id}
                onCheckedChange={(isChecked) => setIsPairKept(!isChecked)}
              />
              <Label className="text-left" htmlFor={id}>{m.data_model_field_delete_pair({ field: pair.label, table: target.data.plural_label })}</Label>
            </div>
          ) : null}
          {table.isError ? (
            <DataModelProblem
              error={table.error}
              failed={m.data_model_table_load_failed()}
              variant="inline"
            />
          ) : null}
          {target.isError ? (
            <DataModelProblem
              error={target.error}
              failed={m.data_model_table_load_failed()}
              variant="inline"
            >
              <Button
                size="xs"
                variant="outline"
                onClick={() => void target.refetch()}
              >{m.data_model_retry()}</Button>
            </DataModelProblem>
          ) : null}
          {remove.isError ? (
            <DataModelProblem
              error={remove.error}
              failed={m.data_model_field_delete_failed()}
              variant="inline"
            />
          ) : null}
        </>
      )}
      pending={remove.isPending}
      size="md"
      title={m.data_model_field_delete_title({ field: field?.label ?? fieldKey })}
      variant="destructive"
      onConfirm={() => remove.mutate({
        tableKey,
        fieldKey,
        pair: pair && !isPairKept ? { tableKey: pair.table_key, fieldKey: pair.field_key } : null,
        idempotencyKey: crypto.randomUUID(),
      })}
      onOpenChange={onOpenChange}
    >
      {relation ? m.data_model_field_delete_relation() : m.data_model_field_delete_description()}
    </ConfirmationDialog>
  );
}
