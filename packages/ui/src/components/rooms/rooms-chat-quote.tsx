import { m } from '@repo/i18n/client';
import IconQuote from '~icons/lucide/quote';
import { Button } from '../button';
import { Popover, PopoverContent } from '../popover';

interface RoomsChatQuoteProps {
  rect: DOMRect
  onQuote: () => void
  onDismiss: () => void
}

export function RoomsChatQuote({ rect, onQuote, onDismiss }: RoomsChatQuoteProps) {
  return (
    <Popover open onOpenChange={(open) => (open ? undefined : onDismiss())}>
      <PopoverContent
        align="center"
        anchor={{ getBoundingClientRect: () => rect }}
        arrow={false}
        finalFocus={false}
        initialFocus={false}
        className="w-auto p-1"
        side={window.matchMedia('(pointer: coarse)').matches ? 'bottom' : 'top'}
      >
        <Button
          size="xs"
          type="button"
          variant="ghost"
          onClick={onQuote}
          onMouseDown={(event) => event.preventDefault()}
        >
          <IconQuote />
          {m.rooms_chat_quote()}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
