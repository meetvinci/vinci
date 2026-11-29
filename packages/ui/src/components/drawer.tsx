import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer';
import { cn } from '../lib/cn';
import type { ComponentProps } from 'react';

const swipeDirections = { top: 'up', bottom: 'down', left: 'left', right: 'right' } as const;

/** `direction` is the edge the drawer slides in from; swiping back towards it closes the drawer. */
function Drawer({ direction = 'bottom', ...props }: Omit<ComponentProps<typeof DrawerPrimitive.Root>, 'swipeDirection'> & { direction?: keyof typeof swipeDirections }) {
  return <DrawerPrimitive.Root data-slot="drawer" swipeDirection={swipeDirections[direction]} {...props} />;
}

function DrawerTrigger({ ...props }: ComponentProps<typeof DrawerPrimitive.Trigger>) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

function DrawerPortal({ ...props }: ComponentProps<typeof DrawerPrimitive.Portal>) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />;
}

function DrawerOverlay({ className, ...props }: ComponentProps<typeof DrawerPrimitive.Backdrop>) {
  return (
    <DrawerPrimitive.Backdrop
      className={cn(
        'fixed inset-0 z-50 bg-black/50 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
        className,
      )}
      data-slot="drawer-overlay"
      {...props}
    />
  );
}

/** The slide and swipe motion comes from the `[data-drawer-content]` rules in styles.css; callers such as the sidebar replace `data-slot`, so the rules key on their own attribute. */
function DrawerContent({ className, children, ...props }: ComponentProps<typeof DrawerPrimitive.Popup>) {
  return (
    <DrawerPortal>
      <DrawerOverlay />
      <DrawerPrimitive.Viewport className="fixed inset-0 z-50">
        <DrawerPrimitive.Popup
          className={cn(
            'group/drawer-content fixed z-50 flex h-auto flex-col bg-background outline-none',
            'data-[swipe-direction=down]:inset-x-0 data-[swipe-direction=down]:bottom-0 data-[swipe-direction=down]:mt-24 data-[swipe-direction=down]:max-h-[80vh] data-[swipe-direction=down]:rounded-t-lg data-[swipe-direction=down]:border-t',
            'data-[swipe-direction=up]:inset-x-0 data-[swipe-direction=up]:top-0 data-[swipe-direction=up]:mb-24 data-[swipe-direction=up]:max-h-[80vh] data-[swipe-direction=up]:rounded-b-lg data-[swipe-direction=up]:border-b',
            'data-[swipe-direction=right]:inset-y-0 data-[swipe-direction=right]:right-0 data-[swipe-direction=right]:w-3/4 data-[swipe-direction=right]:border-l data-[swipe-direction=right]:sm:max-w-sm',
            'data-[swipe-direction=left]:inset-y-0 data-[swipe-direction=left]:left-0 data-[swipe-direction=left]:w-3/4 data-[swipe-direction=left]:border-r data-[swipe-direction=left]:sm:max-w-sm',
            className,
          )}
          data-drawer-content=""
          data-slot="drawer-content"
          {...props}
        >
          <div className="mx-auto mt-2 hidden h-1.5 w-15 shrink-0 rounded-full bg-foreground/20 group-data-[swipe-direction=down]/drawer-content:block" />
          {children}
        </DrawerPrimitive.Popup>
      </DrawerPrimitive.Viewport>
    </DrawerPortal>
  );
}

function DrawerHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-0.5 p-4', className)} data-slot="drawer-header" {...props} />;
}

function DrawerTitle({ className, ...props }: ComponentProps<typeof DrawerPrimitive.Title>) {
  return <DrawerPrimitive.Title className={cn('font-semibold text-foreground', className)} data-slot="drawer-title" {...props} />;
}

function DrawerDescription({ className, ...props }: ComponentProps<typeof DrawerPrimitive.Description>) {
  return <DrawerPrimitive.Description className={cn('text-sm text-muted-foreground', className)} data-slot="drawer-description" {...props} />;
}

export { Drawer, DrawerPortal, DrawerOverlay, DrawerTrigger, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription };
