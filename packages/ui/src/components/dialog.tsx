import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { m } from '@repo/i18n/client';
import { useRef } from 'react';
import X from '~icons/lucide/x';
import { cn } from '../lib/cn';
import type { ComponentProps } from 'react';

function Dialog({ open, defaultOpen, ...props }: DialogPrimitive.Root.Props) {
  const isOpen = open ?? defaultOpen ?? false;

  return <DialogPrimitive.Root data-slot="dialog" open={isOpen} {...props} />;
}

function DialogTrigger({ ...props }: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogClose({ ...props }: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogPortal({ ...props }: ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

/** The overlay is the viewport: it dims the page, scrolls, and holds the popup, as Radix's overlay did. */
function DialogOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Viewport>) {
  return (
    <DialogPrimitive.Viewport
      className={cn(
        'data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
        'fixed inset-0 z-50 bg-black/50 backdrop-blur-xs',
        className,
      )}
      data-slot="dialog-overlay"
      {...props}
    />
  );
}

function DialogContent({
  close = true,
  flush = false,
  closeLabel = m.ui_close(),
  className,
  children,
  initialFocus,
  onFocus,
  ...props
}: ComponentProps<typeof DialogPrimitive.Popup> & {
  close?: boolean
  flush?: boolean
  closeLabel?: string
}) {
  // Like Radix, the default initial focus selects the text of the input it lands on.
  const selectOnFocus = useRef(false);

  return (
    <DialogPortal>
      <DialogOverlay className="scrollbar grid place-items-center overflow-y-auto p-4 [--scrollbar-thumb:color-mix(in_oklab,var(--muted-foreground)_20%,transparent)] [--scrollbar-track:transparent] scrollbar-h-1 scrollbar-thumb-rounded-full scrollbar-w-1">
        <DialogPrimitive.Popup
          className={cn(
            'bg-background data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            'relative z-50 my-4 grid w-full max-w-lg gap-3 rounded-lg border p-5 shadow-lg duration-200 dark:border-border/30',
            'scrollbar [--scrollbar-thumb:color-mix(in_oklab,var(--muted-foreground)_20%,transparent)] [--scrollbar-track:transparent] scrollbar-h-1 scrollbar-thumb-rounded-full scrollbar-w-1',
            flush && 'gap-0 p-0 outline-none',
            className,
          )}
          data-slot="dialog-content"
          initialFocus={initialFocus ?? (() => {
            selectOnFocus.current = true;

            return true;
          })}
          onFocus={(event) => {
            if (selectOnFocus.current) {
              selectOnFocus.current = false;
              if (event.target instanceof HTMLInputElement) {
                event.target.select();
              }
            }
            onFocus?.(event);
          }}
          {...props}
        >
          {children}
          {close ? (
            <DialogPrimitive.Close
              className={cn(
                "absolute top-3 right-3 flex-center size-7 cursor-pointer rounded-md ring-offset-background before:absolute before:-inset-2 before:content-[''] focus:ring-ring",
                'text-muted-foreground/70 transition-colors hover:bg-muted hover:text-muted-foreground',
                'focus:ring-2 focus:ring-offset-2 focus:outline-hidden',
                'disabled:cursor-not-allowed disabled:opacity-50',
                '[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
              )}
            >
              <X className="size-4" />
              <span className="sr-only">{closeLabel}</span>
            </DialogPrimitive.Close>
          ) : null}
        </DialogPrimitive.Popup>
      </DialogOverlay>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('-mx-5 -mt-5 mb-1 flex flex-col gap-1 border-b border-border/50 px-5 pt-4 pr-12 pb-3 text-left', className)}
      data-slot="dialog-header"
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('-mx-5 mt-1 -mb-5 flex flex-col-reverse gap-2 border-t border-border/50 px-5 py-3 sm:flex-row sm:justify-end', className)}
      data-slot="dialog-footer"
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('text-base leading-none font-semibold', className)} data-slot="dialog-title" {...props} />;
}

function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn('text-xs text-muted-foreground', className)} data-slot="dialog-description" {...props} />;
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
