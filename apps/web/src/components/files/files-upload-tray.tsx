import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Progress } from '@repo/ui/progress';
import { skipToken, useQuery } from '@tanstack/react-query';
import { match } from 'ts-pattern';
import { useFilesUpload } from '@/hooks/use-files-upload';
import { filesRequestProblem } from '@/services/files-request/files-request.utils';
import { FILES } from '@/services/files/files.constants';
import { filesUploadRefusal } from '@/services/files/files.utils';
import IconCheck from '~icons/lucide/check';
import IconRetry from '~icons/lucide/rotate-cw';
import IconAlert from '~icons/lucide/triangle-alert';
import IconX from '~icons/lucide/x';
import type * as FilesTypes from '@/types/files.types';

export function FilesUploadTray() {
  const { uploads, retry, dismiss } = useFilesUpload();
  const pending = uploads.filter((state) => state.status === 'pending');
  const failed = uploads.filter((state) => state.status === 'error');
  const done = uploads.length - pending.length - failed.length;

  if (pending.length === 0 && failed.length === 0) {
    return null;
  }

  return (
    <section aria-label={m.files_uploads()} className="absolute inset-x-4 bottom-4 z-40 ml-auto flex max-h-3/5 max-w-80 flex-col rounded-xl border bg-popover text-popover-foreground shadow-lg">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b pr-2 pl-3">
        <h2 aria-live="polite" className="min-w-0 flex-1 truncate text-sm font-medium tabular-nums">
          {pending.length > 0 ? m.files_upload_progress({ done, total: uploads.length }) : m.files_upload_failed_count({ count: failed.length })}
        </h2>
        {pending.length === 0 ? (
          <Button
            aria-label={m.ui_close()}
            size="icon-xs"
            title={m.ui_close()}
            variant="quiet"
            onClick={dismiss}
          ><IconX /></Button>
        ) : null}
      </div>
      <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto p-1.5">
        {uploads.map((state) => (
          <FilesUploadTrayRow
            key={state.mutationId}
            state={state}
            onRetry={() => retry(state)}
          />
        ))}
      </ul>
    </section>
  );
}

interface FilesUploadTrayRowProps {
  state: FilesTypes.FilesUploadState
  onRetry: () => void
}

function FilesUploadTrayRow({ state, onRetry }: FilesUploadTrayRowProps) {
  const refusal = filesUploadRefusal(state.file);
  const progress = useQuery<number>({ queryKey: [...FILES.progressKey, state.id], queryFn: skipToken });

  return (
    <li className="flex flex-col gap-1 rounded-md px-1.5 py-1 text-sm">
      <span className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate">{state.file.name}</span>
        {match(state.status)
          .with('success', () => <IconCheck aria-label={m.files_upload_done()} className="size-3.5 shrink-0 text-muted-foreground" />)
          .with('error', () => (refusal ? null : (
            <Button
              aria-label={m.files_retry_name({ name: state.file.name })}
              size="xs"
              variant="outline"
              onClick={onRetry}
            >
              <IconRetry />
              {m.files_retry()}
            </Button>
          )))
          .otherwise(() => <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{m.files_percent({ percent: Math.round((progress.data ?? 0) * 100) })}</span>)}
      </span>
      {match(state.status)
        .with('error', () => (
          <span className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <IconAlert aria-hidden="true" className="mt-px size-3 shrink-0 text-destructive" />
            {refusal ?? filesRequestProblem({ error: state.error, failed: m.files_upload_failed() })}
          </span>
        ))
        .with('success', () => null)
        .otherwise(() => (
          <Progress
            aria-label={state.file.name}
            className="h-1"
            value={(progress.data ?? 0) * 100}
          />
        ))}
    </li>
  );
}
