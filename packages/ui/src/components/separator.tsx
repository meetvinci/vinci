import { Separator as SeparatorPrimitive } from '@base-ui/react/separator';
import { cva } from 'cva';
import { cn } from '../lib/cn';
import type { VariantProps } from 'cva';
import type * as React from 'react';

const separatorVariants = cva({
  base: 'pointer-events-none shrink-0',
  variants: {
    variant: {
      solid: 'bg-border',
      dotted: 'bg-transparent text-muted-foreground',
    },
    orientation: {
      horizontal: 'w-full',
      vertical: 'h-full',
    },
  },
  compoundVariants: [
    {
      variant: 'solid',
      orientation: 'horizontal',
      className: 'h-px',
    },
    {
      variant: 'solid',
      orientation: 'vertical',
      className: 'w-px',
    },
    {
      variant: 'dotted',
      orientation: 'horizontal',
      className: 'h-px [background:linear-gradient(90deg,currentColor_4px,transparent_4px)_50%_50%/8px_1px_repeat_no-repeat]',
    },
    {
      variant: 'dotted',
      orientation: 'vertical',
      className: 'w-px [background:linear-gradient(180deg,currentColor_4px,transparent_4px)_50%_50%/1px_8px_repeat_no-repeat]',
    },
  ],
  defaultVariants: {
    variant: 'solid',
    orientation: 'horizontal',
  },
});

interface SeparatorProps extends Omit<React.ComponentProps<typeof SeparatorPrimitive>, 'orientation'>, VariantProps<typeof separatorVariants> {}

function Separator({ className, variant = 'solid', orientation = 'horizontal', ...props }: SeparatorProps) {
  return (
    <SeparatorPrimitive
      className={cn(separatorVariants({ variant, orientation }), className)}
      data-slot="separator"
      orientation={orientation}
      {...props}
    />
  );
}

export { Separator, separatorVariants };
