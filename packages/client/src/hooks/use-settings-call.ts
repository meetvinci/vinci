import { m } from '@repo/i18n/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRpc } from './use-rpc';
import type { CallConfigureInput } from '@repo/contracts/universal';

export function useSettingsCall() {
  const queryClient = useQueryClient();
  const { rpc } = useRpc();

  const save = useMutation(rpc.calls.configure.mutationOptions({
    meta: { success: m.settings_saved() },
    onSuccess: (saved) => queryClient.setQueryData(rpc.calls.settings.queryKey(), saved),
  }));

  return {
    isPending: save.isPending,
    problem: save.isError ? m.settings_save_error() : null,
    save: (input: CallConfigureInput) => save.mutate(input),
  };
}
