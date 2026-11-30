import { useNavigate } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import type * as DataModelTypes from '@/types/data-model.types';

export function useDataModelRecordOpen() {
  const navigate = useNavigate();

  return ({ view, tableKey, entryId, replace = false }: DataModelTypes.DataModelRecordTarget) => {
    const target = {
      params: { tableKey, entryId: String(entryId) },
      search: true,
      replace,
    } as const;

    return match(view)
      .with('page', () => navigate({ ...target, to: '/data-model/$tableKey/entries/$entryId/full' }))
      .with('panel', () => navigate({ ...target, to: '/data-model/$tableKey/entries/$entryId' }))
      .exhaustive();
  };
}
