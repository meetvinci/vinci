import { useRender } from '@base-ui/react/use-render';
import { cva } from 'cva';
import { cn } from '../lib/cn';
import type { VariantProps } from 'cva';

export const buttonGlossyEffects = [
  'before:pointer-events-none before:absolute before:inset-0 before:z-10 before:rounded-[inherit]',
  'before:bg-linear-to-b before:from-white/12 before:to-transparent before:p-px',
  'before:mask-exclude before:[mask-clip:content-box,border-box]',
  'before:mask-[linear-gradient(#fff_0_0),linear-gradient(#fff_0_0)]',
  'after:absolute after:inset-0 after:rounded-[inherit]',
  'after:bg-linear-to-b after:from-white after:to-transparent',
  'after:pointer-events-none after:opacity-[.16]',
  'after:transition after:duration-200 after:ease-out',
  'hover:after:opacity-[.24]',
];

const buttonVariants = cva({
  base: [
    'relative inline-flex items-center justify-center gap-2',
    'rounded-md whitespace-nowrap',
    'text-sm font-medium',
    'cursor-pointer',
    'transition-all duration-150',
    'outline-none focus-visible:outline-none',
    'focus-visible:ring-1 focus-visible:ring-ring/50',
    'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  variants: {
    variant: {
      default: ['bg-primary text-primary-foreground hover:bg-primary/90'],
      destructive: ['bg-destructive text-white hover:bg-destructive/90', 'focus-visible:ring-destructive/50'],
      primary: [
        ...buttonGlossyEffects,
        'text-primary-foreground',
        'bg-primary hover:bg-primary/90',
        'shadow-[0_1px_2px_0_rgba(14,18,27,0.24),0_0_0_1px_var(--color-primary)]',
        'active:scale-[0.99] active:transition-none',
      ],
      secondary: [
        'text-secondary-foreground',
        'bg-secondary hover:bg-secondary/90',
        'active:scale-[0.99] active:transition-none',
      ],
      red: [
        ...buttonGlossyEffects,
        'text-destructive-foreground',
        'bg-destructive hover:bg-destructive/90',
        'shadow-[0_1px_2px_0_rgba(14,18,27,0.24),0_0_0_1px_var(--color-destructive)]',
        'focus-visible:ring-destructive/50',
        'active:scale-[0.99] active:transition-none',
      ],
      outline: [
        'text-foreground',
        'border border-input bg-background hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:hover:bg-input/50',
        'active:scale-[0.99] active:transition-none',
      ],
      ghost: [
        'hover:bg-accent hover:text-accent-foreground',
        'active:scale-[0.99] active:transition-none',
      ],
      // On state of a toggle, tinted like the blue badge.
      selected: [
        'bg-blue-50 text-blue-700 hover:bg-blue-100',
        'dark:bg-blue-400/15 dark:text-blue-400 dark:hover:bg-blue-400/20',
        'active:scale-[0.99] active:transition-none',
      ],
      quiet: [
        'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
        'active:scale-[0.99] active:transition-none',
      ],
      cover: ['absolute inset-0 transition-none hover:bg-muted', 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'],
      floating: [
        'border bg-background text-foreground shadow-sm hover:bg-accent',
      ],
      link: ['text-primary', 'underline-offset-4 hover:underline'],
      'link-muted': ['text-muted-foreground', 'underline-offset-4 hover:underline'],
      'link-destructive': ['text-destructive', 'underline-offset-4 hover:underline', 'focus-visible:ring-destructive/50'],
    },
    size: {
      default: 'h-9 px-4 py-2',
      xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
      sm: 'h-8 px-3',
      lg: 'h-11 px-8',
      pill: 'h-9 justify-start rounded-full pr-4 pl-1.5 text-left',
      inline: 'h-auto rounded-sm p-0 font-[inherit] text-[length:inherit]',
      icon: 'size-9 rounded-full',
      'icon-xs': "size-6 rounded-full [&_svg:not([class*='size-'])]:size-3",
      'icon-sm': 'size-8 rounded-full',
      'icon-lg': "size-14 rounded-full [&_svg:not([class*='size-'])]:size-6",
    },
  },
  compoundVariants: [
    { variant: ['primary', 'red'], size: 'default', class: 'h-8.5' },
    { variant: ['primary', 'red'], size: 'sm', class: 'h-7.5' },
    { variant: ['primary', 'red'], size: 'lg', class: 'h-10.5' },
    { variant: ['primary', 'red'], size: 'icon', class: 'size-8.5' },
    { variant: 'cover', class: 'h-auto rounded-md p-0' },
  ],
  defaultVariants: {
    variant: 'primary',
    size: 'default',
  },
});

function Button({
  variant,
  size,
  className,
  render,
  type = 'button',
  ref,
  ...props
}: useRender.ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: {
      className: cn(buttonVariants({
        variant,
        size,
      }), className),
      'data-slot': 'button',
      type,
      ...props,
    },
  });
}

export { Button, buttonVariants };
