import { m } from '@repo/i18n/client';
import { Toaster as Sonner, toast as sonnerToast } from 'sonner';
import { cn } from '../lib/cn';
import { Button } from './button';
import type { ComponentProps, ReactNode } from 'react';
import type { ToastT } from 'sonner';

type ToasterProps = ComponentProps<typeof Sonner>

function Toaster({ theme = 'light', ...props }: ToasterProps) {
  return (
    <Sonner
      className="toaster group"
      position="bottom-center"
      theme={theme}
      toastOptions={{
        closeButton: false,
        duration: 5000,
        classNames: {
          toast: cn(
            'group toast',
            'group-[.toaster]:bg-popover!',
            'group-[.toaster]:text-foreground!',
            'group-[.toaster]:border!',
            'group-[.toaster]:dark:border-white/8!',
            'group-[.toaster]:border-white/10!',
            'group-[.toaster]:shadow-lg!',
            'group-[.toaster]:rounded-xl!',
          ),
          title: 'group-[.toast]:text-xs! group-[.toast]:font-normal!',
          description: 'group-[.toast]:text-muted-foreground! group-[.toast]:leading-none!',
          actionButton: 'group-[.toast]:bg-primary! group-[.toast]:text-primary-foreground!',
          cancelButton: 'group-[.toast]:bg-muted! group-[.toast]:text-muted-foreground!',
        },
      }}
      {...props}
    />
  );
}

interface SonnerToastyAction {
  label: string
  onClick: () => void
}

interface SonnerToastyProps extends Omit<ToastT, 'id' | 'type' | 'title' | 'jsx' | 'delete' | 'promise' | 'action'> {
  id?: number | string
  action?: SonnerToastyAction
}

interface ToastContentProps {
  message?: ReactNode
  emoji?: string | null
  className?: string
  type?: 'success' | 'error' | 'default'
  action?: SonnerToastyAction
}

interface SuccessOutcome {
  data?: { message?: string }
  error?: never
}

interface ErrorOutcome {
  error: {
    client?: {
      userMessage?: string
      icon?: string
    }
  }
  data?: never
}

type ToastMessage = ReactNode | SuccessOutcome | ErrorOutcome

function ToastContent({ message, emoji, className, type = 'default', action }: ToastContentProps) {
  const fallbackMessages = {
    success: m.layout_toast_success(),
    error: m.layout_toast_error(),
    default: m.layout_toast_default(),
  } as const;

  const fallbackMessage = fallbackMessages[type];

  return (
    <div
      className={cn('shadow-elevation relative isolate flex w-full min-w-0 items-center rounded-xl bg-background p-2.5 pr-4 md:w-[320px]', className)}
    >
      {emoji ? (
        <span
          aria-hidden
          className="absolute inset-0 z-0 flex items-center overflow-hidden rounded-[inherit] mask-[linear-gradient(to_right,#000,transparent_75%)]"
        >
          <span className="origin-left translate-x-[-75%] scale-800 text-[2em] opacity-10 blur-xs saturate-150">{emoji}</span>
        </span>
      ) : null}
      <div className="relative flex min-w-0 items-center gap-1 select-none">
        {emoji ? <span className="flex-center size-8 flex-none text-xl">{emoji}</span> : null}
        <span className="text-xs! whitespace-pre-wrap text-secondary-foreground/70">{message ?? fallbackMessage}</span>
      </div>
      {action ? (
        <Button
          className="relative ml-auto shrink-0"
          size="xs"
          variant="outline"
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}

function toastIdFromMessage(message: ReactNode) {
  if (message instanceof Object || message === null || message === undefined || message === true || message === false) {
    return undefined;
  }

  const text = `${message}`;

  if (message !== text) {
    return undefined;
  }

  let hash = 0;

  for (const char of text) {
    hash = (hash << 5) - hash + char.charCodeAt(0);
  }

  return hash.toString();
}

function isOutcome(msg: ToastMessage): msg is SuccessOutcome | ErrorOutcome {
  return msg instanceof Object && (Object.hasOwn(msg, 'error') || Object.hasOwn(msg, 'data'));
}

function isSuccessOutcome(msg: ToastMessage): msg is SuccessOutcome {
  return isOutcome(msg) && !msg.error;
}

function isErrorOutcome(msg: ToastMessage): msg is ErrorOutcome {
  return isOutcome(msg) && Boolean(msg.error);
}

function toasty(messageOrOutcome: ToastMessage, emoji?: string | null, rest?: SonnerToastyProps) {
  let displayMessage: ReactNode;
  let displayEmoji: string | null | undefined;
  let toastType: 'success' | 'error' | 'default' = 'default';

  if (isSuccessOutcome(messageOrOutcome)) {
    displayMessage = messageOrOutcome.data?.message;
    displayEmoji = emoji ?? '✅';
    toastType = 'success';
  } else if (isErrorOutcome(messageOrOutcome)) {
    displayMessage = messageOrOutcome.error.client?.userMessage;
    displayEmoji = messageOrOutcome.error.client?.icon ?? emoji ?? '🔴';
    toastType = 'error';
  } else {
    displayMessage = messageOrOutcome;
    displayEmoji = emoji;
  }

  const { action, ...options } = rest ?? {};
  const toastId = options.id ?? toastIdFromMessage(displayMessage);

  return sonnerToast.custom((id) => (
    <ToastContent
      action={action && {
        label: action.label,
        onClick: () => {
          action.onClick();
          sonnerToast.dismiss(id);
        },
      }}
      className={options.className}
      emoji={displayEmoji}
      message={displayMessage}
      type={toastType}
    />
  ), {
    ...options,
    id: toastId,
  });
}

function toastyDismiss(id: string) {
  sonnerToast.dismiss(id);
}

export { Toaster, toasty, toastyDismiss };

export type { ToastMessage, SuccessOutcome, ErrorOutcome, SonnerToastyProps };
