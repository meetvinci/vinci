import { PreviewCard as PreviewCardPrimitive } from '@base-ui/react/preview-card';
import { cn } from '../lib/cn';
import type { ComponentProps } from 'react';

type HoverCardPositionerProps = Pick<ComponentProps<typeof PreviewCardPrimitive.Positioner>, 'align' | 'alignOffset' | 'side' | 'sideOffset' | 'collisionPadding'>;

function HoverCard({ ...props }: ComponentProps<typeof PreviewCardPrimitive.Root>) {
  return <PreviewCardPrimitive.Root data-slot="hover-card" {...props} />;
}

function HoverCardTrigger({ ...props }: ComponentProps<typeof PreviewCardPrimitive.Trigger>) {
  return <PreviewCardPrimitive.Trigger data-slot="hover-card-trigger" {...props} />;
}

export const HoverCardStyle = 'z-50 w-64 rounded-xl border bg-popover p-4 text-popover-foreground shadow-sm outline-none';

export const HoverCardStyleEffects =
  'data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2';

function HoverCardContent({
  className,
  align = 'center',
  alignOffset,
  side,
  sideOffset = 4,
  collisionPadding = 0,
  ...props
}: ComponentProps<typeof PreviewCardPrimitive.Popup> & HoverCardPositionerProps) {
  return (
    <PreviewCardPrimitive.Portal data-slot="hover-card-portal">
      <PreviewCardPrimitive.Positioner
        positionMethod="fixed"
        align={align}
        alignOffset={alignOffset}
        className="z-50 min-w-max"
        collisionPadding={collisionPadding}
        side={side}
        sideOffset={sideOffset}
      >
        <PreviewCardPrimitive.Popup
          className={cn(HoverCardStyle, HoverCardStyleEffects, className)}
          data-slot="hover-card-content"
          {...props}
        />
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  );
}

export { HoverCard, HoverCardTrigger, HoverCardContent };
