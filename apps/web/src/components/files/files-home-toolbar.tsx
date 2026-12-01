import { fileGroup } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Slider } from '@repo/ui/slider';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { match } from 'ts-pattern';
import { filesSummaryQuery } from '@/services/files/files.client';
import { FILES } from '@/services/files/files.constants';
import IconTrash from '~icons/lucide/trash-2';
import { FilesSearchField } from './files-search-field';
import { FilesUploadButton } from './files-upload-button';
import type { FileGroup } from '@repo/contracts/universal';

interface FilesHomeToolbarProps {
  group: FileGroup
  width: number
  onSearch: (query: string) => void
  onWidth: (width: number) => void
}

export function FilesHomeToolbar({ group, width, onSearch, onWidth }: FilesHomeToolbarProps) {
  const summary = useQuery(filesSummaryQuery());
  const trashed = summary.data?.trashed ?? 0;

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b px-5 py-3">
      <div className="flex items-center gap-2">
        <FilesSearchField onSearch={onSearch} />
        <Button
          aria-label={m.files_trash_open({ count: trashed })}
          render={<Link to="/library/trash" />}
          size="sm"
          title={m.files_trash_open({ count: trashed })}
          variant="outline"
        >
          <IconTrash />
          <span className="max-md:hidden">{m.files_trash()}</span>
          {trashed > 0 ? <span className="text-muted-foreground tabular-nums max-md:hidden">{trashed}</span> : null}
        </Button>
        <FilesUploadButton />
      </div>
      <div className="flex h-6 items-center gap-1">
        <nav aria-label={m.files_group()} className="flex items-center gap-1">
          {fileGroup.options.map((option) => (
            <Button
              aria-current={option === group}
              key={option}
              render={(
                <Link
                  replace
                  search={(previous) => ({ ...previous, group: option === 'kind' ? undefined : option })}
                  to="/library"
                />
              )}
              size="xs"
              variant={option === group ? 'secondary' : 'quiet'}
            >
              {match(option)
                .with('kind', () => m.files_group_kind())
                .with('month', () => m.files_group_month())
                .with('tag', () => m.files_group_tag())
                .exhaustive()}
            </Button>
          ))}
        </nav>
        <span className="flex-1" />
        <Slider
          aria-label={m.files_cover_size()}
          className="w-28 max-sm:hidden"
          max={FILES.coverMax}
          min={FILES.coverMin}
          value={width}
          onValueChange={onWidth}
        />
      </div>
    </div>
  );
}
