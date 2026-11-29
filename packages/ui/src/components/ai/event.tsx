import { m } from '@repo/i18n/client';
import { cva } from 'cva';
import { createContext, use, useLayoutEffect, useRef, useState } from 'react';
import IconLucideBan from '~icons/lucide/ban';
import IconLucideCheck from '~icons/lucide/check';
import IconLucideChevronDown from '~icons/lucide/chevron-down';
import IconLucideCircleAlert from '~icons/lucide/circle-alert';
import IconLucideLoaderCircle from '~icons/lucide/loader-circle';
import IconLucideShieldQuestion from '~icons/lucide/shield-question';
import { cn } from '../../lib/cn';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../collapsible';
import { messageSurface } from './message';
import type { VariantProps } from 'cva';
import type { ComponentProps, ReactNode } from 'react';

type EventStatus = 'running' | 'done' | 'error' | 'approval' | 'denied'

const eventLine = 'flex h-8 max-w-full min-w-0 items-center gap-1.5 text-sm text-muted-foreground data-[status=running]:*:data-[slot=event-label]:shimmer [&_:is(a,button)]:rounded-md [&_:is(a,button)]:outline-none [&_:is(a,button):focus-visible]:ring-2 [&_:is(a,button):focus-visible]:ring-ring';

const eventFocus = 'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

function EventList({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex w-full min-w-0 flex-col items-center py-1', className)} data-slot="event-list" {...props} />;
}

function EventLine({ status, className, children, ...props }: ComponentProps<'div'> & { status?: EventStatus }) {
  return (
    <div className={cn(eventLine, 'px-2', className)} data-slot="event-line" data-status={status} {...props}>
      {children}
      <EventStatusIcon status={status} />
    </div>
  );
}

function EventLabel({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('min-w-0 shrink-0 truncate motion-reduce:shimmer-none', className)} data-slot="event-label" {...props} />;
}

function EventName({ icon, className, children, ...props }: ComponentProps<'span'> & { icon?: ReactNode | ReactNode[] }) {
  const stack = Array.isArray(icon) ? (
    <span aria-hidden="true" className="-my-0.5 flex shrink-0 -space-x-1.5">
      {icon.map((item, index) => (
        <span className="flex size-5 items-center justify-center overflow-hidden rounded-full border border-input bg-background [&>svg]:size-3" key={index}>{item}</span>
      ))}
    </span>
  ) : null;

  return (
    <span className={cn('flex min-w-0 items-center gap-1.5 text-foreground/80', className)} data-slot="event-name" {...props}>
      {stack ?? (icon ? <EventIcon>{icon}</EventIcon> : null)}
      {children === undefined ? null : <span className="min-w-0 truncate">{children}</span>}
    </span>
  );
}

function EventIcon({ className, ...props }: ComponentProps<'span'>) {
  return <span aria-hidden="true" className={cn('flex size-4 shrink-0 items-center justify-center [&_svg]:size-4', className)} data-slot="event-icon" {...props} />;
}

const eventStatusIcons = {
  running: <IconLucideLoaderCircle className="animate-spin text-muted-foreground motion-reduce:animate-none" />,
  done: <IconLucideCheck className="text-success" />,
  error: <IconLucideCircleAlert className="text-destructive" />,
  approval: <IconLucideShieldQuestion className="text-foreground" />,
  denied: <IconLucideBan className="text-muted-foreground" />,
} satisfies Record<EventStatus, ReactNode>;

function EventStatusIcon({ status, isDetailed = false, className }: { status: EventStatus | undefined, isDetailed?: boolean, className?: string }) {
  if (!status || (!isDetailed && (status === 'running' || status === 'done'))) {
    return null;
  }

  const labels = {
    running: m.ui_tool_state_running(),
    done: m.ui_tool_state_completed(),
    error: m.ui_tool_state_error(),
    approval: m.ui_tool_state_approval(),
    denied: m.ui_tool_state_denied(),
  } satisfies Record<EventStatus, string>;

  return (
    <EventIcon aria-hidden={false} className={cn('[&_svg]:size-3', className)} title={labels[status]}>
      {eventStatusIcons[status]}
      <span className="sr-only">{labels[status]}</span>
    </EventIcon>
  );
}

function EventChevron({ className }: { className?: string }) {
  return (
    <EventIcon className={cn('text-muted-foreground transition-transform duration-200 ease-out-quint motion-reduce:transition-none', className)}>
      <IconLucideChevronDown />
    </EventIcon>
  );
}

// A previewed event shows its body cut to about three lines under the line, with a fade at the cut; opening shows it whole.
const EVENT_PREVIEW = { closedRem: 5.25, openRem: 18 } as const;

interface EventPreview {
  isOpen: boolean
  isClamped: boolean
  setClamped: (isClamped: boolean) => void
  setOpen: (isOpen: boolean) => void
}

const EventPreviewContext = createContext<EventPreview | null>(null);

function Event({ hasPreview = false, open, defaultOpen = false, onOpenChange, className, ...props }: Omit<ComponentProps<typeof Collapsible>, 'onOpenChange'> & {
  onOpenChange?: (open: boolean) => void
  /** Shows the body cut to a few lines while closed. Text that fits shows whole, with nothing to open. */
  hasPreview?: boolean
}) {
  const [localOpen, setLocalOpen] = useState(defaultOpen);
  const [isClamped, setClamped] = useState(false);
  const isOpen = open ?? localOpen;

  const setOpen = (next: boolean) => {
    setLocalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <EventPreviewContext value={hasPreview ? { isOpen, isClamped, setClamped, setOpen } : null}>
      <Collapsible
        className={cn('group/event flex w-full min-w-0 flex-col items-center', className)}
        data-slot="event"
        open={isOpen}
        onOpenChange={(next) => setOpen(next)}
        {...props}
      />
    </EventPreviewContext>
  );
}

function EventTrigger({ status, className, children, ...props }: Omit<ComponentProps<typeof CollapsibleTrigger>, 'className'> & { className?: string, status?: EventStatus }) {
  const preview = use(EventPreviewContext);

  if (preview && !preview.isClamped) {
    return <EventLine className={className} status={status}>{children}</EventLine>;
  }

  return (
    <CollapsibleTrigger
      className={cn(eventLine, eventFocus, 'cursor-pointer rounded-md px-2 text-left', className)}
      data-slot="event-trigger"
      data-status={status}
      {...props}
    >
      {children}
      <EventStatusIcon status={status} />
      <EventChevron className="group-data-open/event:rotate-180" />
    </CollapsibleTrigger>
  );
}

function EventContent({ className, children, onClick, ...props }: ComponentProps<typeof CollapsibleContent>) {
  const preview = use(EventPreviewContext);
  const isCut = preview ? preview.isClamped && !preview.isOpen : false;

  // A cut preview opens on a click too, but not on a link or while selecting text; the trigger stays the keyboard control.
  const openPreview: ComponentProps<typeof CollapsibleContent>['onClick'] = (event) => {
    onClick?.(event);

    if (isCut && !(event.target instanceof Element && event.target.closest('a, button')) && !document.getSelection()?.toString()) {
      preview?.setOpen(true);
    }
  };

  return (
    <CollapsibleContent
      className={cn('w-full max-w-lg', preview && 'data-open:animate-none data-closed:animate-none', isCut && 'cursor-pointer')}
      data-slot="event-content"
      keepMounted={preview ? true : undefined}
      // A preview stays visible while closed, as the cut body.
      render={preview ? ({ hidden: _hidden, ...panelProps }) => <div {...panelProps} /> : undefined}
      onClick={openPreview}
      {...props}
    >
      <div className={cn(messageSurface, 'mt-1 mb-2 overflow-hidden', className)}>{children}</div>
    </CollapsibleContent>
  );
}

const eventBodyVariants = cva({
  base: 'scrollbar max-h-72 overflow-y-auto overscroll-contain px-4 py-3 wrap-break-word text-muted-foreground [--scrollbar-thumb:color-mix(in_oklab,var(--muted-foreground)_20%,transparent)] [--scrollbar-track:transparent] scrollbar-h-1 scrollbar-thumb-rounded-full scrollbar-w-1',
  variants: {
    variant: {
      text: 'text-sm whitespace-pre-wrap',
      markdown: 'text-sm',
    },
  },
  defaultVariants: { variant: 'text' },
});

function EventBody({ variant, className, ...props }: ComponentProps<'div'> & VariantProps<typeof eventBodyVariants>) {
  const preview = use(EventPreviewContext);
  const ref = useRef<HTMLDivElement>(null);
  const isCut = preview ? preview.isClamped && !preview.isOpen : false;
  const setClamped = preview?.setClamped;

  // Measured against the closed height, not the box, so the cut holds while the body animates between heights.
  useLayoutEffect(() => {
    const body = ref.current;

    if (!body || !setClamped) {
      return;
    }

    const measure = () => {
      const remPx = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

      setClamped(body.scrollHeight > EVENT_PREVIEW.closedRem * remPx + 1);
    };

    const observer = new ResizeObserver(measure);

    observer.observe(body);
    [...body.children].forEach((child) => observer.observe(child));
    measure();

    return () => observer.disconnect();
  }, [setClamped]);

  const bodyClassName = cn(
    eventBodyVariants({ variant }),
    preview && 'transition-[max-height] duration-200 ease-out-quint motion-reduce:transition-none',
    isCut && 'overflow-hidden mask-[linear-gradient(to_bottom,#000_calc(100%-2rem),transparent)]',
    className,
  );

  return (
    <div
      className={bodyClassName}
      data-slot="event-body"
      ref={ref}
      style={preview ? { maxHeight: `${isCut ? EVENT_PREVIEW.closedRem : EVENT_PREVIEW.openRem}rem` } : undefined}
      {...props}
    />
  );
}

function EventDetails({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex min-w-0 flex-col gap-2 px-4 py-3 text-xs text-muted-foreground in-data-[slot=event-item]:pt-0 in-data-[slot=event-item]:pl-11 *:data-[slot=question-details]:px-0', className)} data-slot="event-details" {...props} />;
}

function EventItems({ className, ...props }: ComponentProps<'ul'>) {
  return <ul className={cn('flex min-w-0 flex-col py-1', className)} data-slot="event-items" {...props} />;
}

function EventItem({ icon, label, preview, description, status, className, children, ...props }: ComponentProps<typeof Collapsible> & {
  icon: ReactNode
  label: string
  preview?: string
  description?: string
  status: EventStatus
}) {
  return (
    <li className="min-w-0" data-slot="event-item">
      <Collapsible className={cn('group/event-item flex min-w-0 flex-col', className)} {...props}>
        <CollapsibleTrigger className={cn(eventFocus, 'flex w-full min-w-0 cursor-pointer items-start gap-3 px-4 py-2 text-left text-sm')}>
          <EventIcon className="mt-0.5 text-muted-foreground">{icon}</EventIcon>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-foreground data-[status=running]:shimmer motion-reduce:shimmer-none" data-status={status}>
              {label}
              {preview ? <span className="ml-1.5 text-muted-foreground">{preview}</span> : null}
            </span>
            {description ? <span className="truncate text-xs text-muted-foreground">{description}</span> : null}
          </span>
          <span className="mt-0.5 flex shrink-0 items-center gap-2">
            <EventStatusIcon isDetailed status={status} />
            <EventChevron className="group-data-open/event-item:rotate-180" />
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <EventDetails>{children}</EventDetails>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

export { Event, EventBody, EventContent, EventDetails, EventItem, EventItems, EventLabel, EventLine, EventList, EventName, EventTrigger };
export type { EventStatus };
