import { useRpc, useSettingsCall } from '@repo/client/react';
import { CALL } from '@repo/contracts/universal';
import { env } from '@repo/env/client';
import { m } from '@repo/i18n/client';
import { Label } from '@repo/ui/label';
import { PanelContent, PanelDescription, PanelRow, PanelTitle } from '@repo/ui/panel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/select';
import { SettingsGroup } from '@repo/ui/settings/settings-group';
import { Switch } from '@repo/ui/switch';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { SettingsVoice } from '@/components/settings/settings-voice';
import { SETTINGS_CALL } from '@/services/settings/settings.constants';

interface SettingsCallProps {
  isReadOnly: boolean
}

export function SettingsCall({ isReadOnly }: SettingsCallProps) {
  const { rpc } = useRpc();
  const { data: settings } = useSuspenseQuery(rpc.calls.settings.queryOptions());
  const save = useSettingsCall();
  const allowId = useId();
  const isDisabled = isReadOnly || save.isPending;

  return (
    <SettingsGroup title={m.settings_call()}>
      <PanelRow>
        <PanelContent>
          <Label htmlFor={allowId}>{m.settings_call_allow()}</Label>
          <PanelDescription>{m.settings_call_allow_hint({ name: env.VITE_APP_NAME })}</PanelDescription>
          {settings.isAllowed && !settings.isAvailable ? <PanelDescription>{m.settings_call_needs_key()}</PanelDescription> : null}
        </PanelContent>
        <Switch
          checked={settings.isAllowed}
          disabled={isDisabled}
          id={allowId}
          onCheckedChange={(isAllowed) => save.save({ isAllowed })}
        />
      </PanelRow>
      <SettingsVoice
        accents={CALL.voiceAccents}
        description={m.settings_call_voice_hint()}
        disabled={isDisabled}
        title={m.settings_call_voice()}
        value={settings.voice}
        voices={CALL.voices}
        onChange={(voice) => save.save({ voice })}
      />
      <SettingsCallMinutes
        description={m.settings_call_max_minutes_hint()}
        disabled={isDisabled}
        options={SETTINGS_CALL.maxMinutes}
        title={m.settings_call_max_minutes()}
        value={settings.maxMinutes}
        onChange={(maxMinutes) => save.save({ maxMinutes })}
      />
      <SettingsCallMinutes
        description={m.settings_call_daily_minutes_hint()}
        disabled={isDisabled}
        options={SETTINGS_CALL.dailyMinutes}
        title={m.settings_call_daily_minutes()}
        value={settings.dailyMinutes}
        onChange={(dailyMinutes) => save.save({ dailyMinutes })}
      />
      {save.problem ? <p className="px-4 pb-3 text-xs text-destructive" role="alert">{save.problem}</p> : null}
    </SettingsGroup>
  );
}

interface SettingsCallMinutesProps {
  title: string
  description: string
  options: readonly number[]
  value: number
  disabled: boolean
  onChange: (minutes: number) => void
}

function SettingsCallMinutes({ title, description, options, value, disabled, onChange }: SettingsCallMinutesProps) {
  const minutes = [...new Set([...options, value])].sort((left, right) => left - right);

  return (
    <PanelRow>
      <PanelContent>
        <PanelTitle>{title}</PanelTitle>
        <PanelDescription>{description}</PanelDescription>
      </PanelContent>
      <Select
        disabled={disabled}
        items={minutes.map((count) => ({ value: String(count), label: m.settings_call_minutes({ count }) }))}
        value={String(value)}
        onValueChange={(next) => onChange(Number(next))}
      >
        <SelectTrigger aria-label={title} className="w-auto">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {minutes.map((count) => <SelectItem key={count} value={String(count)}>{m.settings_call_minutes({ count })}</SelectItem>)}
        </SelectContent>
      </Select>
    </PanelRow>
  );
}
