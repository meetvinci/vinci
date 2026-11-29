import { Select as SelectPrimitive } from '@base-ui/react/select';
import { cva } from 'cva';
import Check from '~icons/lucide/check';
import ChevronDown from '~icons/lucide/chevron-down';
import { cn } from '../lib/cn';
import type { VariantProps } from 'cva';
import type { ComponentProps } from 'react';

const selectTriggerVariants = cva({
  base: [
    'flex items-center justify-between gap-2 rounded-md text-sm whitespace-nowrap outline-none',
    'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-placeholder:text-muted-foreground',
    '*:data-[slot=select-value]:line-clamp-1 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  variants: {
    variant: {
      default: 'h-9 w-full border border-input bg-transparent px-3 shadow-xs dark:bg-input/30',
      ghost: 'h-8 w-auto border border-transparent bg-transparent px-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground',
      field: 'h-11.5 w-full rounded-xl border border-input bg-background px-4 shadow-sm dark:bg-card',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

/** A single choice; it never reports an empty value, since no item carries one. */
function Select<Value>({ onValueChange, ...props }: Omit<SelectPrimitive.Root.Props<Value>, 'onValueChange'> & { onValueChange?: (value: Value) => void }) {
  return (
    <SelectPrimitive.Root
      data-slot="select"
      onValueChange={(value) => {
        if (value !== null) {
          onValueChange?.(value);
        }
      }}
      {...props}
    />
  );
}

function SelectValue({ ...props }: ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

type SelectTriggerProps = ComponentProps<typeof SelectPrimitive.Trigger> & VariantProps<typeof selectTriggerVariants>;

function SelectTrigger({ className, variant, children, ...props }: SelectTriggerProps) {
  return (
    <SelectPrimitive.Trigger
      className={cn(selectTriggerVariants({ variant }), className)}
      data-slot="select-trigger"
      {...props}
    >
      {children}
      <SelectPrimitive.Icon render={<ChevronDown className="size-4 opacity-50" />} />
    </SelectPrimitive.Trigger>
  );
}

type SelectPositionerProps = Pick<ComponentProps<typeof SelectPrimitive.Positioner>, 'align' | 'alignOffset' | 'side' | 'sideOffset' | 'collisionPadding'>;

function SelectContent({
  className,
  children,
  align = 'start',
  alignOffset,
  side,
  sideOffset = 0,
  collisionPadding = 10,
  ...props
}: ComponentProps<typeof SelectPrimitive.Popup> & SelectPositionerProps) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        align={align}
        alignItemWithTrigger={false}
        alignOffset={alignOffset}
        className="z-50 min-w-max"
        collisionPadding={collisionPadding}
        side={side}
        sideOffset={sideOffset}
      >
        <SelectPrimitive.Popup
          className={cn(
            'relative z-50 scrollbar max-h-(--available-height) min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md [--scrollbar-thumb:color-mix(in_oklab,var(--muted-foreground)_20%,transparent)] [--scrollbar-track:transparent] scrollbar-h-1 scrollbar-thumb-rounded-full scrollbar-w-1',
            'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            'data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1',
            className,
          )}
          data-slot="select-content"
          {...props}
        >
          <SelectPrimitive.List className="w-full min-w-(--anchor-width) scroll-my-1 p-1">
            {children}
          </SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground',
        'data-disabled:pointer-events-none data-disabled:opacity-50',
        className,
      )}
      data-slot="select-item"
      {...props}
    >
      <span className="absolute right-2 flex-center size-3.5">
        <SelectPrimitive.ItemIndicator>
          <Check className="size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue };
