import { Link, useParams } from '@tanstack/react-router';
import { match, P } from 'ts-pattern';
import type { ComponentProps } from 'react';

interface DataModelFieldLinkProps extends Omit<ComponentProps<'a'>, 'href'> {
  tableKey: string
  fieldKey?: string
}

export function DataModelFieldLink({ tableKey, fieldKey, ...props }: DataModelFieldLinkProps) {
  const current = useParams({ strict: false });

  return match(fieldKey)
    .with(P.string, (key) => (
      <Link
        params={{ tableKey, fieldKey: key }}
        search={current.tableKey === tableKey ? true : {}}
        to="/data-model/$tableKey/fields/$fieldKey/edit"
        {...props}
      />
    ))
    .otherwise(() => (
      <Link
        params={{ tableKey }}
        search={current.tableKey === tableKey ? true : {}}
        to="/data-model/$tableKey/fields/create"
        {...props}
      />
    ));
}
