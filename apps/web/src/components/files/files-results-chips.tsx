import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { filesSearchFilters } from '@/services/files-search/files-search.utils';
import IconX from '~icons/lucide/x';
import type { FileResultsSearch } from '@repo/contracts/universal';

interface FilesResultsChipsProps {
  params: FileResultsSearch
  onChange: (change: FileResultsSearch) => void
}

export function FilesResultsChips({ params, onChange }: FilesResultsChipsProps) {
  const chips = filesSearchFilters(params);

  if (chips.length === 0) {
    return null;
  }

  return (
    <ul aria-label={m.files_filters()} className="flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <li key={chip.key}>
          <Button
            aria-label={m.files_filter_remove({ label: chip.label })}
            className="max-w-64"
            size="xs"
            variant="outline"
            onClick={() => onChange({ [chip.key]: undefined })}
          >
            <span className="truncate">{chip.label}</span>
            <IconX className="text-muted-foreground" />
          </Button>
        </li>
      ))}
    </ul>
  );
}
