'use client';

import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';
import CheckIcon from '~icons/lucide/check';
import { cn } from '../lib/cn';
import type * as React from 'react';

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        'peer size-4 shrink-0 rounded-sm border border-input shadow-xs transition-shadow outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground dark:bg-input/30 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground dark:data-checked:bg-primary',
        className,
      )}
      nativeButton
      data-slot="checkbox"
      render={(buttonProps) => <button {...buttonProps} type="button" />}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="grid place-content-center text-current transition-none" data-slot="checkbox-indicator">
        <CheckIcon className="size-3.5 text-current" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
