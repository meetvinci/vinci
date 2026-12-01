import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { filesRequestProblem } from '@/services/files-request/files-request.utils';
import IconRefresh from '~icons/lucide/refresh-cw';
import IconAlert from '~icons/lucide/triangle-alert';
import type { ReactNode } from 'react';

interface FilesProblemProps {
  error: Error | null
  failed: string
  variant?: 'block' | 'inline'
  onRetry?: () => void
  children?: ReactNode
}

export function FilesProblem({ error, failed, variant = 'block', onRetry, children }: FilesProblemProps) {
  if (variant === 'inline') {
    return (
      <div className="flex min-w-0 flex-col items-start gap-1" role="alert">
        <p className="flex items-start gap-1.5 text-left text-xs text-foreground">
          <IconAlert aria-hidden="true" className="mt-px size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 wrap-anywhere">{filesRequestProblem({ error, failed })}</span>
        </p>
        {children ? <div className="flex items-center gap-1">{children}</div> : null}
      </div>
    );
  }

  return (
    <div className="flex max-w-xl flex-col items-start gap-2 p-4" role="alert">
      <p className="text-sm text-foreground">{filesRequestProblem({ error, failed })}</p>
      <div className="flex items-center gap-2">
        {onRetry ? (
          <Button
            size="sm"
            variant="outline"
            onClick={onRetry}
          >
            <IconRefresh className="size-3.5" />
            {m.files_try_again()}
          </Button>
        ) : null}
        {children}
      </div>
    </div>
  );
}
