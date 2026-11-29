import { m } from '@repo/i18n/client';
import { BotAvatar } from '@repo/ui/bots/bot-avatar';
import { Button } from '@repo/ui/button';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@repo/ui/hover-card';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useSectionScope } from '@/hooks/use-section-scope';
import { roomsLink } from '@/services/rooms/rooms.client';
import IconMessageCircle from '~icons/lucide/message-circle';
import type { Bot } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface RoomsMentionCardProps {
  bot: Bot
  children: ReactNode
}

export function RoomsMentionCard({ bot, children }: RoomsMentionCardProps) {
  const [open, setOpen] = useState(false);
  const { isAdmin } = useSectionScope();

  const trigger = (
    <button
      className="align-baseline outline-none focus-visible:*:ring-2 focus-visible:*:ring-ring"
      type="button"
      onClick={() => setOpen(true)}
    >
      {children}
    </button>
  );

  return (
    <HoverCard open={open} onOpenChange={setOpen}>
      <HoverCardTrigger
        closeDelay={100}
        delay={200}
        render={trigger}
      />
      <HoverCardContent className="flex w-auto min-w-44 flex-col gap-3" side="top">
        <div className="flex min-w-0 items-center gap-3">
          <BotAvatar
            animate={false}
            bot={bot}
            size={32}
          />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{bot.name}</span>
            <span className="truncate text-xs text-muted-foreground">@{bot.handle}</span>
          </div>
        </div>
        {isAdmin ? null : (
          <Button
            className="w-full"
            render={<Link {...roomsLink(bot)} />}
            size="xs"
            variant="outline"
          >
            <IconMessageCircle />
            {m.rooms_mention_direct()}
          </Button>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}
