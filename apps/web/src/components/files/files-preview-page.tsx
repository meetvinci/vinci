import { m } from '@repo/i18n/client';
import { cn } from '@repo/ui/cn';
import { useState } from 'react';
import { filesSearchCrop } from '@/services/files-search/files-search.utils';
import { FILES } from '@/services/files/files.constants';
import { filesPageUrl } from '@/services/files/files.utils';
import { FilesPreviewMarks } from './files-preview-marks';
import type { FileHit, FileItem } from '@repo/contracts/universal';

interface FilesPreviewPageProps {
  file: FileItem
  page: number
  hit: FileHit | undefined
  fit: 'whole' | 'crop'
}

export function FilesPreviewPage({ file, page, hit, fit }: FilesPreviewPageProps) {
  const [natural, setNatural] = useState<number | null>(null);
  const marks = hit?.marks.filter((mark) => mark.page === page) ?? [];
  const crop = filesSearchCrop({ marks });
  const ratio = natural ?? (file.cover ? file.cover.height / file.cover.width : 1 / FILES.aspects.page);
  const surface = file.kind === 'image' || file.kind === 'slides' ? 'picture' : 'paper';
  const height = `(100cqw * ${String(ratio * crop.zoom)})`;

  const image = (
    <img
      alt={m.files_page_alt({ name: file.name, page })}
      className="block size-full object-cover object-top"
      decoding="async"
      draggable={false}
      loading="lazy"
      src={filesPageUrl({ fileId: file.id, page })}
      onLoad={({ currentTarget: { naturalHeight, naturalWidth } }) => setNatural(naturalHeight / naturalWidth)}
    />
  );

  if (fit === 'whole') {
    return (
      <div className={cn('relative size-full overflow-hidden', file.kind === 'image' ? 'bg-muted' : 'bg-white')}>
        {image}
        <FilesPreviewMarks
          isWords={hit?.closeness === 'words'}
          marks={marks}
          surface={surface}
        />
      </div>
    );
  }

  return (
    <div className="relative size-full overflow-hidden bg-white [container-type:size]">
      <div
        className="absolute"
        style={{
          width: `${String(crop.zoom * 100)}cqw`,
          left: `${String(-crop.left * crop.zoom * 100)}cqw`,
          height: `calc${height}`,
          top: `clamp(min(0px, 100cqh - ${height}), 50cqh - ${String(crop.middle)} * ${height}, 0px)`,
        }}
      >
        {image}
        <FilesPreviewMarks
          isWords={hit?.closeness === 'words'}
          marks={marks}
          surface={surface}
        />
      </div>
    </div>
  );
}
