import { useMutationState, useQueryClient } from '@tanstack/react-query';
import { dataModelEntryAttempt } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';

export function useDataModelEntryAttempts() {
  const queryClient = useQueryClient();

  const edits = useMutationState({
    filters: { mutationKey: DATA_MODEL.editKey },
    select: ({ mutationId, state }) => ({ mutationId, status: state.status }),
  });

  return edits.flatMap(({ mutationId }) => dataModelEntryAttempt(queryClient, { mutationId }));
}
