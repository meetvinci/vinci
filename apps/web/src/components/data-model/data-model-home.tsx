import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyIcons, EmptyTitle } from '@repo/ui/empty';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from '@tanstack/react-router';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { dataModelTables } from '@/services/data-model/data-model.utils';
import IconPlus from '~icons/lucide/plus';
import IconTable from '~icons/lucide/table-2';

export function DataModelHome() {
  const schema = useQuery(dataModelSchemaQuery());

  if (schema.isPending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3 p-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-72" />
        <Skeleton className="h-4 w-56" />
      </div>
    );
  }

  if (schema.isError) {
    return (
      <DataProblem
        error={schema.error}
        failed={m.data_model_tables_load_failed()}
        onRetry={() => void schema.refetch()}
      />
    );
  }

  const first = dataModelTables(schema.data.tables).at(0);

  if (first) {
    return (
      <Navigate
        replace
        params={{ tableKey: first.table }}
        to="/data-model/$tableKey"
      />
    );
  }

  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyIcons><IconTable /></EmptyIcons>
        <EmptyTitle>{m.data_model_empty_title()}</EmptyTitle>
        <EmptyDescription>{m.data_model_empty_description()}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button render={<Link to="/data-model/create" />}>
          <IconPlus />
          {m.data_model_table_new()}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
