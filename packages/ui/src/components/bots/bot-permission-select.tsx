import { BOT_PERMISSION_HINTS, BOT_PERMISSION_LABELS } from '@repo/client/client';
import { botFields } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../select';
import type { BotPermission } from '@repo/client/client';

interface BotPermissionSelectProps {
  value: BotPermission
  disabled?: boolean
  onChange: (value: BotPermission) => void
}

export function BotPermissionSelect({ value, disabled, onChange }: BotPermissionSelectProps) {
  return (
    <div className="flex flex-col gap-1">
      <Select
        disabled={disabled}
        items={botFields.shape.permission.options.map((option) => ({ value: option, label: BOT_PERMISSION_LABELS[option]() }))}
        value={value}
        onValueChange={(next) => onChange(botFields.shape.permission.parse(next))}
      >
        <SelectTrigger aria-label={m.rooms_bot_permission()}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {botFields.shape.permission.options.map((option) => <SelectItem key={option} value={option}>{BOT_PERMISSION_LABELS[option]()}</SelectItem>)}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">{BOT_PERMISSION_HINTS[value]()}</p>
    </div>
  );
}
