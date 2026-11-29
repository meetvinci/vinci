import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { cn } from '../lib/cn';
import { floatingArrowPlacement, useArrowHeight } from './floating-arrow';
import type { ComponentProps } from 'react';

type PositionerProps = Pick<ComponentProps<typeof TooltipPrimitive.Positioner>, 'align' | 'alignOffset' | 'side' | 'collisionPadding'> & { sideOffset?: number };

function TooltipProvider({ delay = 700, timeout = 300, ...props }: ComponentProps<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider delay={delay} timeout={timeout} {...props} />;
}

function Tooltip({ ...props }: ComponentProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function TooltipTrigger({ ...props }: ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
  arrow = true,
  className,
  align,
  alignOffset,
  side,
  sideOffset = 4,
  collisionPadding = 0,
  hidden,
  children,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Popup> & PositionerProps & { arrow?: boolean }) {
  const [arrowRef, arrowHeight] = useArrowHeight();

  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        arrowPadding={0}
        className="z-50 min-w-max"
        collisionPadding={collisionPadding}
        hidden={hidden}
        side={side}
        sideOffset={sideOffset + arrowHeight}
      >
        <TooltipPrimitive.Popup
          className={cn(
            'animate-in bg-foreground text-background fade-in-0 zoom-in-95',
            'data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            'data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
            'z-50 w-fit origin-(--transform-origin) rounded-md px-3 py-1.5 text-xs text-balance',
            className,
          )}
          data-slot="tooltip-content"
          {...props}
        >
          {children}
          {arrow ? (
            <TooltipPrimitive.Arrow className={cn(floatingArrowPlacement, 'data-uncentered:invisible')} ref={arrowRef} render={<span />}>
              <svg className="z-50 size-2.5 translate-y-[calc(-50%-2px)] rotate-45 rounded-[2px] bg-foreground fill-foreground" height={5} preserveAspectRatio="none" viewBox="0 0 30 10" width={10}>
                <polygon points="0,0 30,0 15,10" />
              </svg>
            </TooltipPrimitive.Arrow>
          ) : null}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
