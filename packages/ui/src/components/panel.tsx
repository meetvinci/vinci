import { useRender } from '@base-ui/react/use-render';
import { cn } from '../lib/cn';
import type { ComponentProps } from 'react';

function Panel({ className, variant = 'card', ...props }: ComponentProps<'section'> & { variant?: 'card' | 'soft' }) {
  return (
    <section
      className={cn(
        '@container/panel flex flex-col divide-y divide-border/40 overflow-hidden',
        variant === 'card' && 'rounded-lg border bg-card text-card-foreground',
        variant === 'soft' && 'divide-transparent rounded-xl bg-muted/40',
        className,
      )}
      data-slot="panel"
      {...props}
    />
  );
}

function PanelHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center gap-3 px-4 py-3', className)} data-slot="panel-header" {...props} />;
}

function PanelIcon({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground [&_svg]:size-4', className)} data-slot="panel-icon" {...props} />;
}

function PanelRow({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center gap-4 px-4 py-3 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground', className)} data-slot="panel-row" {...props} />;
}

function PanelContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex min-w-0 flex-1 flex-col gap-0.5', className)} data-slot="panel-content" {...props} />;
}

function PanelTitle({ className, render, ref, ...props }: useRender.ComponentProps<'h2'>) {
  return useRender({
    defaultTagName: 'h2',
    render,
    ref,
    props: { className: cn('text-sm font-medium', className), 'data-slot': 'panel-title', ...props },
  });
}

function PanelDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-xs text-pretty text-muted-foreground', className)} data-slot="panel-description" {...props} />;
}

function PanelFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center justify-end gap-2 px-4 py-3', className)} data-slot="panel-footer" {...props} />;
}

export { Panel, PanelContent, PanelDescription, PanelFooter, PanelHeader, PanelIcon, PanelRow, PanelTitle };
