import { Link, useParams } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import type * as DataModelTypes from '@/types/data-model.types';
import type { ComponentProps } from 'react';

interface DataModelRecordLinkProps extends Omit<ComponentProps<'a'>, 'href'> {
  view: DataModelTypes.DataModelRecordView
  tableKey: string
  entryId: number
}

export function DataModelRecordLink({ view, tableKey, entryId, ...props }: DataModelRecordLinkProps) {
  const current = useParams({ strict: false });
  const params = { tableKey, entryId: String(entryId) };
  const search = current.tableKey === tableKey ? true : {};

  return match(view)
    .with('page', () => (
      <Link
        params={params}
        search={search}
        to="/data-model/$tableKey/entries/$entryId/full"
        {...props}
      />
    ))
    .with('panel', () => (
      <Link
        params={params}
        search={search}
        to="/data-model/$tableKey/entries/$entryId"
        {...props}
      />
    ))
    .exhaustive();
}
