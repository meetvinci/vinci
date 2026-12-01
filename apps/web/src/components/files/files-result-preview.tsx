import { m } from '@repo/i18n/client';
import { useFilesSurroundings } from '@/hooks/use-files-surroundings';
import { filesSearchPlace } from '@/services/files-search/files-search.utils';
import { FilesPreview } from './files-preview';
import { FilesResultLink } from './files-result-link';
import type { FileHit, FileItem } from '@repo/contracts/universal';

interface FilesResultPreviewProps {
  file: FileItem
  hit: FileHit
}

export function FilesResultPreview({ file, hit }: FilesResultPreviewProps) {
  const { ref, passages } = useFilesSurroundings<HTMLDivElement>(file);

  return (
    <div className="size-full" ref={ref}>
      <FilesResultLink
        isTile
        aria-label={m.files_open_at({ name: file.name, place: filesSearchPlace({ file, hit }) })}
        className="block size-full overflow-hidden rounded-md border border-black/15 shadow-xs outline-offset-2 outline-foreground focus-visible:outline-2 dark:border-white/10"
        fileId={file.id}
        passageId={hit.id}
      >
        <FilesPreview
          file={file}
          fit="crop"
          hit={hit}
          passages={passages}
        />
      </FilesResultLink>
    </div>
  );
}
