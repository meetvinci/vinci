import { m } from '@repo/i18n/client';
import { useState } from 'react';
import { FILES } from '@/services/files/files.constants';
import { filesClock, filesPageUrl } from '@/services/files/files.utils';
import IconPlay from '~icons/lucide/play';
import { FilesMarks } from './files-marks';
import { FilesPreviewFrame } from './files-preview-frame';
import type { FileHit, FileItem } from '@repo/contracts/universal';

interface FilesPreviewVideoProps {
  file: FileItem
  page: number
  hit: FileHit | undefined
}

export function FilesPreviewVideo({ file, page, hit }: FilesPreviewVideoProps) {
  const [missing, setMissing] = useState<number | null>(null);
  const wanted = hit ? Math.min(hit.ordinal + 1, FILES.framesMax) : page;
  const frame = wanted === missing ? file.cover?.page ?? 1 : wanted;
  const start = hit?.location.time_start_ms ?? 0;
  const duration = file.duration_ms ?? 0;

  return (
    <FilesPreviewFrame className="bg-zinc-900 text-white">
      <img
        alt={m.files_frame_alt({ name: file.name })}
        className="absolute inset-0 size-full object-contain"
        decoding="async"
        draggable={false}
        loading="lazy"
        src={filesPageUrl({ fileId: file.id, page: frame })}
        onError={() => setMissing(wanted)}
      />
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-linear-to-t from-black/80 to-transparent px-4 pt-10 pb-4">
        {hit ? (
          <span className="line-clamp-3 px-4 text-center text-base font-medium">
            <FilesMarks
              hit={hit}
              room={FILES.rooms.caption}
              surface="dark"
              text={hit.text}
            />
          </span>
        ) : null}
        <span className="flex items-center gap-2 text-xs tabular-nums">
          <IconPlay aria-hidden="true" className="size-3.5" />
          {hit ? filesClock(start) : null}
          <span className="relative h-1 flex-1 rounded-full bg-white/30">
            {duration > 0 ? <span className="absolute inset-y-0 left-0 rounded-full bg-blue-400" style={{ width: `${String(start / duration * 100)}%` }} /> : null}
          </span>
          {filesClock(duration)}
        </span>
      </span>
    </FilesPreviewFrame>
  );
}
