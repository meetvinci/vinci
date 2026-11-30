import { useRender } from '@base-ui/react/use-render';
import { cva } from 'cva';
import { cn } from '../lib/cn';
import type { VariantProps } from 'cva';
import type { ComponentProps } from 'react';

const tableVariants = cva({
  base: 'group/table caption-bottom text-sm',
  variants: {
    variant: {
      default: 'w-full',
      sheet: 'table-fixed border-separate border-spacing-0 outline-none',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

function Table({ className, variant = 'default', ...props }: ComponentProps<'table'> & VariantProps<typeof tableVariants>) {
  return <table className={cn(tableVariants({ variant }), className)} data-slot="table" data-variant={variant} {...props} />;
}

function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead className={cn('group-data-[variant=default]/table:[&_tr]:border-b', className)} data-slot="table-header" {...props} />;
}

function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody className={cn('group-data-[variant=default]/table:[&_tr:last-child]:border-0', className)} data-slot="table-body" {...props} />;
}

interface TableRowProps {
  selected?: boolean
}

function TableRow({ className, selected = false, ...props }: ComponentProps<'tr'> & TableRowProps) {
  return (
    <tr
      className={cn('group/table-row group-data-[variant=default]/table:border-b', className)}
      data-selected={selected}
      data-slot="table-row"
      {...props}
    />
  );
}

interface TablePinProps {
  pinned?: boolean
}

function TableHead({ className, pinned = false, ...props }: ComponentProps<'th'> & TablePinProps) {
  return (
    <th
      className={cn(
        'h-9 text-left align-middle font-medium whitespace-nowrap text-foreground',
        'group-data-[variant=default]/table:px-2',
        'group-data-[variant=sheet]/table:sticky group-data-[variant=sheet]/table:top-0 group-data-[variant=sheet]/table:z-20 group-data-[variant=sheet]/table:border-r group-data-[variant=sheet]/table:border-b group-data-[variant=sheet]/table:bg-background group-data-[variant=sheet]/table:p-0',
        'group-data-[variant=sheet]/table:data-[pinned=true]:z-30',
        className,
      )}
      data-pinned={pinned}
      data-slot="table-head"
      {...props}
    />
  );
}

const tableHeadButtonVariants = cva({
  base: 'flex h-9 w-full min-w-0 cursor-pointer items-center gap-1.5 px-2 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted data-popup-open:bg-muted [&_svg]:pointer-events-none [&_svg]:shrink-0',
  variants: {
    variant: {
      default: 'font-medium text-foreground',
      quiet: 'font-normal text-muted-foreground hover:text-foreground focus-visible:text-foreground',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

function TableHeadButton({ className, variant, render, ref, type = 'button', ...props }: useRender.ComponentProps<'button'> & VariantProps<typeof tableHeadButtonVariants>) {
  return useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: {
      className: cn(tableHeadButtonVariants({ variant }), className),
      'data-slot': 'table-head-button',
      type,
      ...props,
    },
  });
}

function TableCell({ className, pinned = false, ...props }: ComponentProps<'td'> & TablePinProps) {
  return (
    <td
      className={cn(
        'align-middle data-[pinned=true]:sticky data-[pinned=true]:z-10',
        'group-data-[variant=default]/table:p-2',
        'group-data-[variant=sheet]/table:h-8 group-data-[variant=sheet]/table:border-r group-data-[variant=sheet]/table:border-b group-data-[variant=sheet]/table:bg-background group-data-[variant=sheet]/table:p-0',
        'group-data-[variant=sheet]/table:group-data-[selected=true]/table-row:bg-muted',
        className,
      )}
      data-pinned={pinned}
      data-slot="table-cell"
      {...props}
    />
  );
}

export { Table, TableBody, TableCell, TableHead, TableHeadButton, TableHeader, TableRow };
