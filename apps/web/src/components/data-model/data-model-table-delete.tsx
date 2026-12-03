import { Errors } from '@repo/errors/universal';
import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelSchemaQuery, dataModelTableRemove } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelFieldName, dataModelTableName } from '@/services/data-model/data-model.utils';

interface DataModelTableDeleteProps {
  tableKey: string
  onOpenChange: (isOpen: boolean) => void
  onDeleted: () => Promise<void>
}

export function DataModelTableDelete({ tableKey, onOpenChange, onDeleted }: DataModelTableDeleteProps) {
  const schema = useQuery(dataModelSchemaQuery());
  const tables = schema.data?.tables ?? [];
  const table = tables.find((item) => item.table === tableKey);

  const remove = useMutation({
    mutationFn: dataModelTableRemove,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onSuccess: onDeleted,
  });

  const refused = remove.error instanceof Errors.DATA_REFUSED ? remove.error.data.fields ?? [] : [];

  const linking = [
    ...tables.flatMap((other) => (other.table === tableKey ? [] : other.fields
      .filter((field) => field.relation?.type === 'm2o' && field.relation.table === tableKey && other.meta?.hidden !== true)
      .map((field) => ({ table: other.table, field: field.field })))),
    ...refused,
  ].filter((link, index, all) => all.findIndex((item) => item.table === link.table && item.field === link.field) === index);

  const nameOf = (link: { table: string; field: string }) => {
    const other = tables.find((item) => item.table === link.table);
    const field = other?.fields.find((item) => item.field === link.field);

    return { table: other ? dataModelTableName({ table: other, isPlural: true }) : link.table, field: field ? dataModelFieldName(field) : link.field };
  };

  const canDelete = schema.isSuccess && table !== undefined && linking.length === 0;

  return (
    <ConfirmationDialog
      canConfirm={canDelete}
      confirmLabel={m.data_model_table_delete()}
      details={(
        <>
          {linking.length > 0 ? (
            <div className="flex flex-col gap-1.5 text-left">
              <p className="text-sm text-foreground">{m.data_model_table_delete_linked()}</p>
              <ul className="flex flex-col gap-1 rounded-md border px-3 py-2 text-xs text-foreground">
                {linking.map((link) => (
                  <li key={`${link.table}.${link.field}`}>
                    <Link
                      className="underline-offset-2 hover:underline"
                      params={{ tableKey: link.table, fieldKey: link.field }}
                      to="/data-model/$tableKey/fields/$fieldKey/delete"
                    >
                      {m.data_model_table_delete_field(nameOf(link))}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {schema.isError ? (
            <DataProblem
              error={schema.error}
              failed={m.data_model_table_load_failed()}
              variant="inline"
            />
          ) : null}
          {remove.isError && refused.length === 0 ? (
            <DataProblem
              error={remove.error}
              failed={m.data_model_table_delete_failed()}
              variant="inline"
            />
          ) : null}
        </>
      )}
      pending={remove.isPending}
      size="md"
      title={m.data_model_table_delete_title({ table: table ? dataModelTableName({ table, isPlural: true }) : tableKey })}
      variant="destructive"
      onConfirm={() => remove.mutate({ tableKey })}
      onOpenChange={onOpenChange}
    >
      {m.data_model_table_delete_description()}
    </ConfirmationDialog>
  );
}
