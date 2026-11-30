import { m } from '@repo/i18n/client';
import { cn } from '@repo/ui/cn';
import { match } from 'ts-pattern';
import type { FileCloseness } from '@repo/contracts/universal';

interface FilesClosenessProps {
  closeness: FileCloseness
}

export function FilesCloseness({ closeness }: FilesClosenessProps) {
  const { label, level } = match(closeness)
    .with('words', () => ({ label: m.files_closeness_words(), level: 3 }))
    .with('very_close', () => ({ label: m.files_closeness_very_close(), level: 3 }))
    .with('close', () => ({ label: m.files_closeness_close(), level: 2 }))
    .with('less_close', () => ({ label: m.files_closeness_less_close(), level: 1 }))
    .exhaustive();

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" title={closeness === 'words' ? m.files_closeness_words_about() : m.files_closeness_about()}>
      <span aria-hidden="true" className="flex items-end gap-px">
        <span className={cn('h-1.5 w-0.75 rounded-full', level >= 1 ? 'bg-foreground/70' : 'bg-foreground/15')} />
        <span className={cn('h-2 w-0.75 rounded-full', level >= 2 ? 'bg-foreground/70' : 'bg-foreground/15')} />
        <span className={cn('h-2.5 w-0.75 rounded-full', level >= 3 ? 'bg-foreground/70' : 'bg-foreground/15')} />
      </span>
      {label}
    </span>
  );
}
