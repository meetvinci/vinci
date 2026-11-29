import { Autocomplete as AutocompletePrimitive } from '@base-ui/react/autocomplete';
import { cva } from 'cva';
import IconSearch from '~icons/lucide/search';
import { cn } from '../lib/cn';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';
import type { VariantProps } from 'cva';
import type { ComponentProps, ReactNode } from 'react';

const commandVariants = cva({
  base: 'flex size-full flex-col overflow-hidden',
  variants: {
    variant: {
      default: 'rounded-md bg-popover text-popover-foreground',
      ghost: 'bg-transparent text-foreground',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

interface CommandProps extends Omit<ComponentProps<'div'>, 'onChange'>, VariantProps<typeof commandVariants> {
  /** The typed query; the caller filters the items it renders. */
  value?: string
  onValueChange?: (value: string) => void
  /** Arrow keys wrap from the last item to the first and back. */
  loop?: boolean
}

/** A search field over an inline list: the first item starts highlighted, arrow keys move the highlight and Enter runs it. */
function Command({ className, variant, value, onValueChange, loop = false, children, ...props }: CommandProps) {
  return (
    <div className={cn(commandVariants({ variant }), className)} data-slot="command" tabIndex={-1} {...props}>
      <AutocompletePrimitive.Root
        inline
        keepHighlight
        open
        autoHighlight="always"
        loopFocus={loop}
        mode="none"
        value={value}
        onOpenChange={(_open, details) => details.allowPropagation()}
        onValueChange={(next, details) => {
          // Running an item or pressing Escape leaves the query as typed.
          if (details.reason !== 'item-press' && details.reason !== 'escape-key') {
            onValueChange?.(next);
          }
        }}
      >
        {children}
      </AutocompletePrimitive.Root>
    </div>
  );
}

/** The bare query field, for a header laid out by the caller. */
function CommandField({ className, ...props }: ComponentProps<typeof AutocompletePrimitive.Input>) {
  return (
    <AutocompletePrimitive.Input
      data-1p-ignore
      autoComplete="off"
      className={cn('bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm', className)}
      data-slot="command-field"
      {...props}
    />
  );
}

function CommandInput({ className, start, ...props }: ComponentProps<typeof AutocompletePrimitive.Input> & { start?: ReactNode }) {
  return (
    <div className="flex h-9 items-center gap-2 border-b px-3" data-slot="command-input-wrapper">
      <IconSearch className="size-4 shrink-0 opacity-50" />
      {start}
      <AutocompletePrimitive.Input
        data-1p-ignore
        autoComplete="off"
        className={cn('flex h-9 w-full bg-transparent text-sm outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50', className)}
        data-slot="command-input"
        {...props}
      />
    </div>
  );
}

function CommandList({ className, ...props }: ComponentProps<typeof AutocompletePrimitive.List>) {
  return <AutocompletePrimitive.List className={cn('scrollbar max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto outline-hidden [--scrollbar-thumb:color-mix(in_oklab,var(--muted-foreground)_20%,transparent)] [--scrollbar-track:transparent] scrollbar-h-1 scrollbar-thumb-rounded-full scrollbar-w-1', className)} data-slot="command-list" {...props} />;
}

/** Shown in place of the items; the caller renders it only when nothing matches. */
function CommandEmpty(props: ComponentProps<'div'>) {
  return <div className="py-6 text-center text-sm text-muted-foreground" data-slot="command-empty" {...props} />;
}

function CommandGroup({ className, heading, children, ...props }: ComponentProps<typeof AutocompletePrimitive.Group> & { heading?: ReactNode }) {
  return (
    <AutocompletePrimitive.Group
      className={cn('overflow-hidden p-1 text-foreground', className)}
      data-slot="command-group"
      {...props}
    >
      {heading ? <AutocompletePrimitive.GroupLabel className="px-2 py-1.5 text-xs font-medium text-muted-foreground" data-slot="command-group-heading">{heading}</AutocompletePrimitive.GroupLabel> : null}
      {children}
    </AutocompletePrimitive.Group>
  );
}

function CommandItem({ className, ...props }: ComponentProps<typeof AutocompletePrimitive.Item>) {
  return (
    <AutocompletePrimitive.Item
      className={cn(
        'relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none',
        'data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50',
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      data-slot="command-item"
      {...props}
    />
  );
}

function CommandDialog({
  title,
  description,
  value,
  onValueChange,
  children,
  ...props
}: Omit<ComponentProps<typeof Dialog>, 'children'> & Pick<CommandProps, 'value' | 'onValueChange'> & {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Dialog {...props}>
      <DialogContent className="mt-[12vh] max-w-2xl gap-0 self-start overflow-hidden p-0" close={false}>
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description}</DialogDescription>
        <Command
          className={cn(
            '**:data-[slot=command-input]:h-12 **:data-[slot=command-input]:text-base **:data-[slot=command-input-wrapper]:h-12',
            '**:data-[slot=command-item]:px-3 **:data-[slot=command-item]:py-2 **:data-[slot=command-list]:max-h-[min(32rem,60vh)]',
          )}
          value={value}
          onValueChange={onValueChange}
        >
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export { Command, CommandDialog, CommandEmpty, CommandField, CommandGroup, CommandInput, CommandItem, CommandList };
