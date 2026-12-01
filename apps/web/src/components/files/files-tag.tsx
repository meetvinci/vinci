import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { filesSearchTag } from '@/services/files-search/files-search.utils';
import IconX from '~icons/lucide/x';

interface FilesTagProps {
  tag: string
  onSearch?: (query: string) => void
  onRemove?: () => void
}

export function FilesTag({ tag, onSearch, onRemove }: FilesTagProps) {
  return (
    <span className="inline-flex h-5 max-w-full min-w-0 items-center rounded-md bg-muted text-xs text-foreground/80">
      {onSearch ? (
        <button
          className="truncate rounded-md px-1.5 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          title={m.files_tag_search({ tag })}
          type="button"
          onClick={() => onSearch(filesSearchTag(tag))}
        >{tag}</button>
      ) : <span className="truncate px-1.5">{tag}</span>}
      {onRemove ? (
        <Button
          aria-label={m.files_tag_remove({ tag })}
          className="-ml-1 size-5 shrink-0"
          size="icon-xs"
          title={m.files_tag_remove({ tag })}
          variant="quiet"
          onClick={onRemove}
        ><IconX className="size-2.5" /></Button>
      ) : null}
    </span>
  );
}
