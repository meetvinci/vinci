import { useRender } from '@base-ui/react/use-render';
import IconSpinner from '~icons/svg-spinners/90-ring-with-bg';
import { cn } from '../lib/cn';
import { buttonVariants } from './button';
import type { Button } from './button';
import type { ComponentProps, ReactNode } from 'react';

export interface ButtonLoadingProps extends Omit<ComponentProps<typeof Button>, 'loading'> {
  loading: boolean
  loadingIcon?: () => ReactNode
}

function ButtonLoading({ variant, size, className, loading, render, ref, ...rest }: ButtonLoadingProps) {
  return useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: {
      className: cn(buttonVariants({
        variant,
        size,
      }), 'gap-x-2 select-none', className),
      disabled: loading,
      ...rest,
      children: render ? (
        rest.children
      ) : (
        <>
          {loading && !rest.loadingIcon ? <IconSpinner className="animate-spin" /> : null}
          {rest.children}
        </>
      ),
    },
  });
}

export { ButtonLoading };
