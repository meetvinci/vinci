import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { match } from 'ts-pattern';
import { useFilesEdit } from '@/hooks/use-files-edit';
import { filesStatusLine, filesStatusText } from '@/services/files/files.utils';
import IconEye from '~icons/lucide/eye';
import IconEyeOff from '~icons/lucide/eye-off';
import IconLock from '~icons/lucide/lock';
import IconRetry from '~icons/lucide/rotate-cw';
import IconAlert from '~icons/lucide/triangle-alert';
import IconSpinner from '~icons/svg-spinners/90-ring-with-bg';
import type { FileItem } from '@repo/contracts/universal';

interface FilesStatusProps {
  file: FileItem
  variant?: 'line' | 'block'
}

export function FilesStatus({ file, variant = 'line' }: FilesStatusProps) {
  const text = filesStatusText(file);

  if (text === '') {
    return null;
  }

  const icon = match(file.status)
    .with('pending', () => <IconSpinner aria-hidden="true" className="mt-0.5 size-3 shrink-0 motion-reduce:hidden" />)
    .with('failed', () => <IconAlert aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-destructive" />)
    .with('encrypted', () => <IconLock aria-hidden="true" className="mt-0.5 size-3 shrink-0" />)
    .with('unsupported', 'empty', () => <IconEyeOff aria-hidden="true" className="mt-0.5 size-3 shrink-0" />)
    .with('ready', 'partial', () => <IconEye aria-hidden="true" className="mt-0.5 size-3 shrink-0" />)
    .exhaustive();

  return (
    <span className={cn('flex max-w-full min-w-0 items-center gap-1.5 text-xs text-muted-foreground', variant === 'block' && 'flex-wrap')}>
      <span className="flex min-w-0 items-start gap-1.5" title={variant === 'line' ? text : undefined}>
        {icon}
        <span className={cn('min-w-0', variant === 'line' && 'truncate')}>{variant === 'line' ? filesStatusLine(file) : text}</span>
      </span>
      {file.status === 'failed' ? <FilesStatusRetry file={file} /> : null}
    </span>
  );
}

interface FilesStatusRetryProps {
  file: FileItem
}

function FilesStatusRetry({ file }: FilesStatusRetryProps) {
  const { retry } = useFilesEdit();

  return (
    <Button
      aria-label={m.files_retry_name({ name: file.name })}
      className="shrink-0"
      size="xs"
      variant="outline"
      onClick={() => retry({ fileId: file.id })}
    >
      <IconRetry />
      {m.files_retry()}
    </Button>
  );
}
