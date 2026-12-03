import { Link, useParams } from '@tanstack/react-router';
import type * as DataModelTypes from '@/types/data-model.types';
import type { ComponentProps } from 'react';

interface DataModelEntryLinkProps extends Omit<ComponentProps<'a'>, 'href'>, DataModelTypes.DataModelEntryTarget {}

export function DataModelEntryLink({ view, tableKey, entryKey, ...props }: DataModelEntryLinkProps) {
  const current = useParams({ strict: false });
  const params = { tableKey, entryKey };
  const search = current.tableKey === tableKey ? true : {};

  if (view === 'page') {
    return (
      <Link
        params={params}
        search={search}
        to="/data-model/$tableKey/entries/$entryKey/full"
        {...props}
      />
    );
  }

  return (
    <Link
      params={params}
      search={search}
      to="/data-model/$tableKey/entries/$entryKey"
      {...props}
    />
  );
}
