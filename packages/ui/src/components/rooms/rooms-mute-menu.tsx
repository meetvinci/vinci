import { ROOMS_MUTE_DURATIONS, ROOMS_MUTE_LEVELS } from '@repo/client/client';
import { m } from '@repo/i18n/client';
import IconBell from '~icons/lucide/bell';
import IconBellOff from '~icons/lucide/bell-off';
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from '../dropdown-menu';
import type { RoomsChat } from '@repo/client/client';
import type { useChatSettings } from '@repo/client/react';

interface RoomsMuteMenuProps {
  chat: RoomsChat
  settings: ReturnType<typeof useChatSettings>
}

export function RoomsMuteMenu({ chat, settings }: RoomsMuteMenuProps) {
  return chat.isMuted ? (
    <DropdownMenuItem onClick={settings.unmute}>
      <IconBell className="size-4" />
      {m.rooms_unmute()}
    </DropdownMenuItem>
  ) : ROOMS_MUTE_LEVELS.map((level) => (
    <DropdownMenuSub key={String(level.isFullyMuted)}>
      <DropdownMenuSubTrigger>
        <IconBellOff className="size-4" />
        {level.label()}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuLabel className="max-w-56 text-xs font-normal text-muted-foreground">{level.hint()}</DropdownMenuLabel>
        {ROOMS_MUTE_DURATIONS.map((item) => (
          <DropdownMenuItem
            key={item.duration}
            onClick={() => settings.mute({ duration: item.duration, isFullyMuted: level.isFullyMuted })}
          >
            {item.label()}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  ));
}
