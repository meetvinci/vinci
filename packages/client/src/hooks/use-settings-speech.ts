import { m } from '@repo/i18n/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRpc } from './use-rpc';
import type { SpeechConfigureInput } from '@repo/contracts/universal';

export function useSettingsSpeech() {
  const queryClient = useQueryClient();
  const { rpc } = useRpc();

  const save = useMutation(rpc.speech.configure.mutationOptions({
    meta: { success: m.settings_saved() },
    onSuccess: (saved) => queryClient.setQueryData(rpc.speech.settings.queryKey(), saved),
  }));

  return {
    isPending: save.isPending,
    problem: save.isError ? m.settings_save_error() : null,
    save: (input: SpeechConfigureInput) => save.mutate(input),
  };
}
