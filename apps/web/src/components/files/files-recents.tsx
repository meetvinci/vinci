import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useFilesSearch } from '@/hooks/use-files-search';
import IconClock from '~icons/lucide/clock';
import IconX from '~icons/lucide/x';

export function FilesRecents() {
  const { recents, search, forget } = useFilesSearch();

  if (recents.length === 0) {
    return null;
  }

  return (
    <nav aria-label={m.files_recents()} className="flex flex-wrap items-center gap-1.5 pt-3">
      <IconClock aria-hidden="true" className="size-3.5 text-muted-foreground" />
      {recents.map((recent) => (
        <Button
          className="max-w-64"
          key={recent}
          size="xs"
          variant="outline"
          onClick={() => search(recent)}
        ><span className="truncate">{recent}</span></Button>
      ))}
      <Button
        aria-label={m.files_recents_clear()}
        size="icon-xs"
        title={m.files_recents_clear()}
        variant="quiet"
        onClick={forget}
      ><IconX /></Button>
    </nav>
  );
}
