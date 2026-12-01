import { m } from '@repo/i18n/client';
import { Checkbox } from '@repo/ui/checkbox';
import { cn } from '@repo/ui/cn';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useFilesSeen } from '@/hooks/use-files-seen';
import { filesPassagesQuery } from '@/services/files/files.client';
import { FILES } from '@/services/files/files.constants';
import { filesAspect, filesFacts, filesHasPages, filesStops } from '@/services/files/files.utils';
import { FilesIcon } from './files-icon';
import { FilesPreview } from './files-preview';
import { FilesStatus } from './files-status';
import { FilesTag } from './files-tag';
import type { FileItem } from '@repo/contracts/universal';

interface FilesCoverProps {
  file: FileItem
  isSelected: boolean
  isSelecting: boolean
  onToggle: (fileId: string) => void
  onSearch: (query: string) => void
}

export function FilesCover({ file, isSelected, isSelecting, onToggle, onSearch }: FilesCoverProps) {
  const { ref, isSeen } = useFilesSeen<HTMLElement>();
  const aspectRatio = Math.min(FILES.coverAspectMax, Math.max(FILES.coverAspectMin, filesAspect({ file, isCrop: false })));

  return (
    <article className="group/cover flex min-w-0 flex-col gap-2 sm:w-(--files-cover)" ref={ref}>
      <div className={cn('relative rounded-xs transition-transform duration-200 motion-safe:group-hover/cover:-translate-y-0.5', isSelected && 'outline-2 outline-offset-4 outline-blue-500')} style={{ aspectRatio }}>
        {isSeen ? (
          <>
            <FilesCoverLink file={file} />
            <span className={cn('absolute top-2 left-2 flex rounded-sm bg-background transition-opacity', !isSelecting && !isSelected && 'opacity-0 group-hover/cover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100')}>
              <Checkbox
                aria-label={m.files_select({ name: file.name })}
                checked={isSelected}
                className="size-5"
                onCheckedChange={() => onToggle(file.id)}
              />
            </span>
          </>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex min-w-0 items-center gap-1.5 text-sm text-foreground" title={`${file.name}\n${filesFacts(file)}`}>
          <FilesIcon className="size-3.5" kind={file.kind} />
          <span className="truncate">{file.name}</span>
        </span>
        <div className="flex h-6 min-w-0 items-center gap-1 overflow-hidden">
          {isSeen ? <FilesCoverTags file={file} onSearch={onSearch} /> : null}
        </div>
      </div>
    </article>
  );
}

interface FilesCoverLinkProps {
  file: FileItem
}

function FilesCoverLink({ file }: FilesCoverLinkProps) {
  const [stop, setStop] = useState<number | null>(null);
  const stops = filesStops(file);
  const hasPassages = !filesHasPages(file) && (file.status === 'ready' || file.status === 'partial');
  const passages = useInfiniteQuery({ ...filesPassagesQuery(file), enabled: hasPassages });
  const isStack = stops.length > 1 && (file.kind === 'pdf' || file.kind === 'document');
  const sheet = 'absolute inset-0 rounded-xs border border-black/15 bg-zinc-100 dark:bg-zinc-300';

  return (
    <>
      {isStack ? (
        <>
          <span aria-hidden="true" className={cn(sheet, 'translate-1')} />
          <span aria-hidden="true" className={cn(sheet, 'translate-0.5')} />
        </>
      ) : null}
      <Link
        search
        aria-label={m.files_open({ name: file.name })}
        className="relative block size-full overflow-hidden rounded-xs border border-black/15 shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/10"
        params={{ fileId: file.id }}
        to="/library/$fileId"
        onPointerLeave={() => setStop(null)}
        onPointerMove={(event) => {
          if (event.pointerType !== 'mouse' || stops.length < 2) {
            return;
          }

          const { left, width } = event.currentTarget.getBoundingClientRect();
          setStop(Math.min(stops.length - 1, Math.max(0, Math.floor((event.clientX - left) / width * stops.length))));
        }}
      >
        <FilesPreview
          file={file}
          page={stop === null ? undefined : stops[stop]}
          passages={passages.data?.pages[0]?.data}
        />
        {stop === null ? null : (
          <span aria-hidden="true" className="absolute inset-x-2 bottom-2 flex gap-0.5 rounded-full bg-white/70 p-0.5">
            {stops.map((page, index) => <span className={cn('h-1 flex-1 rounded-full', index === stop ? 'bg-zinc-900' : 'bg-zinc-900/20')} key={page} />)}
          </span>
        )}
      </Link>
    </>
  );
}

interface FilesCoverTagsProps extends FilesCoverLinkProps {
  onSearch: (query: string) => void
}

function FilesCoverTags({ file, onSearch }: FilesCoverTagsProps) {
  if (file.status !== 'ready') {
    return <FilesStatus file={file} />;
  }

  return (
    <>
      {file.tags.slice(0, FILES.tagsShown).map((tag) => (
        <FilesTag
          key={tag}
          tag={tag}
          onSearch={onSearch}
        />
      ))}
      {file.tags.length > FILES.tagsShown ? (
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums" title={file.tags.slice(FILES.tagsShown).join(', ')}>{m.files_tags_more({ count: file.tags.length - FILES.tagsShown })}</span>
      ) : null}
    </>
  );
}
