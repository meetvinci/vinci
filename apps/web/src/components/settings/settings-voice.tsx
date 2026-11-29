import { PanelContent, PanelDescription, PanelRow, PanelTitle } from '@repo/ui/panel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/select';
import { settingsVoiceLabel } from '@/services/settings/settings.utils';

interface SettingsVoiceProps<Voice extends string> {
  title: string
  description: string
  voices: readonly Voice[]
  accents?: Partial<Record<Voice, string>>
  value: Voice
  disabled: boolean
  onChange: (voice: Voice) => void
}

export function SettingsVoice<Voice extends string>({ title, description, voices, accents, value, disabled, onChange }: SettingsVoiceProps<Voice>) {
  return (
    <PanelRow>
      <PanelContent>
        <PanelTitle>{title}</PanelTitle>
        <PanelDescription>{description}</PanelDescription>
      </PanelContent>
      <Select
        disabled={disabled}
        items={voices.map((voice) => ({ value: voice, label: settingsVoiceLabel(voice, accents?.[voice]) }))}
        value={value}
        onValueChange={(next) => onChange(voices.find((voice) => voice === next) ?? value)}
      >
        <SelectTrigger aria-label={title} className="w-auto">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {voices.map((voice) => <SelectItem key={voice} value={voice}>{settingsVoiceLabel(voice, accents?.[voice])}</SelectItem>)}
        </SelectContent>
      </Select>
    </PanelRow>
  );
}
