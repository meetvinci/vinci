import { Link, useParams } from '@tanstack/react-router';
import type { ComponentProps } from 'react';

interface DataModelFieldLinkProps extends Omit<ComponentProps<'a'>, 'href'> {
  tableKey: string
  fieldKey?: string
}

export function DataModelFieldLink({ tableKey, fieldKey, ...props }: DataModelFieldLinkProps) {
  const current = useParams({ strict: false });
  const search = current.tableKey === tableKey ? true : {};

  if (fieldKey === undefined) {
    return (
      <Link
        params={{ tableKey }}
        search={search}
        to="/data-model/$tableKey/fields/create"
        {...props}
      />
    );
  }

  return (
    <Link
      params={{ tableKey, fieldKey }}
      search={search}
      to="/data-model/$tableKey/fields/$fieldKey/edit"
      {...props}
    />
  );
}
