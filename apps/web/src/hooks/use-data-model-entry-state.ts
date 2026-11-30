import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { match } from 'ts-pattern';
import { useDataModelEntryAttempts } from '@/hooks/use-data-model-entry-attempts';
import { dataModelEntryPrune } from '@/services/data-model/data-model.client';
import { dataModelEntryFailures } from '@/services/data-model/data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';

export function useDataModelEntryState(entryId: number) {
  const queryClient = useQueryClient();
  const attempts = useDataModelEntryAttempts().filter((attempt) => attempt.entry.id === entryId);
  const failures = dataModelEntryFailures(attempts);
  const isSaving = attempts.some((attempt) => attempt.status === 'pending');
  const [watched, setWatched] = useState({ entryId, hasSaved: false });

  if (watched.entryId !== entryId || (isSaving && !watched.hasSaved)) {
    setWatched({ entryId, hasSaved: isSaving });
  }

  const status = match({
    isSaving,
    failed: failures.length,
    hasSaved: watched.entryId === entryId && watched.hasSaved,
  })
    .returnType<DataModelTypes.DataModelEntryStatus>()
    .with({ isSaving: true }, () => 'saving')
    .when(({ failed }) => failed > 0, () => 'failed')
    .with({ hasSaved: true }, () => 'saved')
    .otherwise(() => 'idle');

  return {
    status,
    failures,
    dismiss: (id: number) => dataModelEntryPrune(queryClient, { dismissed: [id] }),
  };
}
