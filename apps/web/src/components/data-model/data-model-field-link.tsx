import { Link, useMatchRoute, useParams } from '@tanstack/react-router';
import { match, P } from 'ts-pattern';
import type { ComponentProps } from 'react';

interface DataModelFieldLinkProps extends Omit<ComponentProps<'a'>, 'href'> {
  tableKey: string
  fieldKey?: string
}

export function DataModelFieldLink({ tableKey, fieldKey, ...props }: DataModelFieldLinkProps) {
  const current = useParams({ strict: false });
  const matchRoute = useMatchRoute();
  const entryId = current.tableKey === tableKey ? current.entryId : undefined;
  const isPage = matchRoute({ to: '/data-model/$tableKey/entries/$entryId/full', fuzzy: true }) !== false;

  return match({
    entryId,
    fieldKey,
    isPage,
  })
    .with({
      entryId: P.string,
      fieldKey: P.string,
      isPage: true,
    }, (record) => (
      <Link
        search
        params={{ tableKey, entryId: record.entryId, fieldKey: record.fieldKey }}
        to="/data-model/$tableKey/entries/$entryId/full/fields/$fieldKey/edit"
        {...props}
      />
    ))
    .with({ entryId: P.string, isPage: true }, (record) => (
      <Link
        search
        params={{ tableKey, entryId: record.entryId }}
        to="/data-model/$tableKey/entries/$entryId/full/fields/create"
        {...props}
      />
    ))
    .with({ entryId: P.string, fieldKey: P.string }, (record) => (
      <Link
        search
        params={{ tableKey, entryId: record.entryId, fieldKey: record.fieldKey }}
        to="/data-model/$tableKey/entries/$entryId/fields/$fieldKey/edit"
        {...props}
      />
    ))
    .with({ entryId: P.string }, (record) => (
      <Link
        search
        params={{ tableKey, entryId: record.entryId }}
        to="/data-model/$tableKey/entries/$entryId/fields/create"
        {...props}
      />
    ))
    .with({ fieldKey: P.string }, (sheet) => (
      <Link
        params={{ tableKey, fieldKey: sheet.fieldKey }}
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
