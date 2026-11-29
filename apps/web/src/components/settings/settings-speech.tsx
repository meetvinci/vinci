import { useRpc, useSettingsSpeech } from '@repo/client/react';
import { SPEECH } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { SettingsGroup } from '@repo/ui/settings/settings-group';
import { useSuspenseQuery } from '@tanstack/react-query';
import { SettingsVoice } from '@/components/settings/settings-voice';

interface SettingsSpeechProps {
  isReadOnly: boolean
}

export function SettingsSpeech({ isReadOnly }: SettingsSpeechProps) {
  const { rpc } = useRpc();
  const { data: settings } = useSuspenseQuery(rpc.speech.settings.queryOptions());
  const save = useSettingsSpeech();

  return (
    <SettingsGroup title={m.settings_speech()}>
      <SettingsVoice
        description={m.settings_speech_voice_hint()}
        disabled={isReadOnly || save.isPending}
        title={m.settings_speech_voice()}
        value={settings.voice}
        voices={SPEECH.voices}
        onChange={(voice) => save.save({ voice })}
      />
      {save.problem ? <p className="px-4 pb-3 text-xs text-destructive" role="alert">{save.problem}</p> : null}
    </SettingsGroup>
  );
}
