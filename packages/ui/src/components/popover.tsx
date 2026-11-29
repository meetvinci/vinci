import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { cn } from '../lib/cn';
import { FloatingArrow, floatingArrowBorderOffset, floatingArrowPlacement, useArrowHeight } from './floating-arrow';
import type { ComponentProps } from 'react';

type PopoverPositionerProps = Pick<ComponentProps<typeof PopoverPrimitive.Positioner>, 'align' | 'alignOffset' | 'anchor' | 'side' | 'collisionPadding'> & { sideOffset?: number };

function Popover({ ...props }: ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger({ ...props }: ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverContent({
  className,
  align = 'center',
  alignOffset,
  anchor,
  side,
  sideOffset = 4,
  collisionPadding = 0,
  arrow = true,
  container,
  children,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Popup> & PopoverPositionerProps & { arrow?: boolean; container?: HTMLElement }) {
  const [arrowRef, arrowHeight] = useArrowHeight();

  return (
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Positioner
        positionMethod="fixed"
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        arrowPadding={0}
        className="z-50 min-w-max"
        collisionPadding={collisionPadding}
        side={side}
        sideOffset={sideOffset + arrowHeight}
      >
        <PopoverPrimitive.Popup
          className={cn(
            'bg-popover text-popover-foreground data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            'data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
            'z-50 w-72 origin-(--transform-origin) rounded-xl border p-4 shadow-sm outline-hidden',
            className,
          )}
          data-slot="popover-content"
          {...props}
        >
          <div style={{ overflow: 'hidden' }}>{children}</div>
          {arrow ? (
            <PopoverPrimitive.Arrow className={cn(floatingArrowPlacement, floatingArrowBorderOffset, 'data-uncentered:invisible')} data-slot="popover-arrow" ref={arrowRef} render={<span />}>
              <FloatingArrow className="text-popover" style={{ display: 'block' }} />
            </PopoverPrimitive.Arrow>
          ) : null}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverTrigger, PopoverContent };
