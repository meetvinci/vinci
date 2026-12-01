import { cva } from 'cva';
import { useId } from 'react';
import { cn } from '../lib/cn';
import type { VariantProps } from 'cva';
import type * as React from 'react';

const inputVariants = cva({
  variants: {
    variant: {
      default: [
        'flex h-9 w-full min-w-0 px-3 py-1.5 [[type=color]]:p-1',
        'rounded-md border border-input',
        'bg-transparent dark:bg-input/30',
        'text-base md:text-sm',
        'shadow-xs',
        'outline-none',
        'transition-[color,box-shadow]',

        'placeholder:text-sm placeholder:text-muted-foreground',

        'selection:bg-primary selection:text-primary-foreground',

        'focus-visible:border-ring',
        'focus-visible:ring-ring/50',
        'focus-visible:ring-[3px]',

        'disabled:cursor-not-allowed',
        'disabled:opacity-50',

        'data-[invalid=true]:border-destructive/80',
        'data-[invalid=true]:ring-destructive/20',
        'data-[invalid=true]:text-destructive',
        'data-[invalid=true]:placeholder:text-destructive/80',

        'aria-invalid:border-destructive/80',
        'aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40',
        'aria-invalid:text-destructive',
        'aria-invalid:placeholder:text-destructive/80',

        'file:inline-flex file:h-7',
        'file:border-0 file:bg-transparent',
        'file:text-sm file:font-medium',
        'file:text-foreground',
      ],
      cell: 'size-full min-h-6 min-w-0 bg-transparent text-sm text-foreground outline-none',
      'cell-end': 'size-full min-h-6 min-w-0 bg-transparent text-right text-sm text-foreground outline-none',
      name: 'h-7 w-full min-w-0 truncate rounded-md bg-transparent px-1.5 text-base font-medium text-foreground outline-none hover:bg-accent read-only:hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-2 focus-visible:ring-ring md:text-sm',
      title: 'h-10 w-full min-w-0 rounded-md bg-transparent px-2 text-xl font-semibold text-foreground outline-none placeholder:text-muted-foreground hover:bg-muted read-only:hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-2 focus-visible:ring-ring',
    },
  },
  defaultVariants: { variant: 'default' },
});

function Input({ className, variant, type, id, ...props }: React.ComponentProps<'input'> & VariantProps<typeof inputVariants>) {
  const autoId = useId();

  return (
    <input
      className={cn(inputVariants({ variant }), className)}
      data-slot="input"
      id={id ?? autoId}
      type={type}
      {...props}
    />
  );
}

export { Input };
