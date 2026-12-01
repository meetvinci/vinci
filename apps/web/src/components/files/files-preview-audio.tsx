import { cn } from '@repo/ui/cn';
import { match } from 'ts-pattern';
import { FILES } from '@/services/files/files.constants';
import { filesBars, filesClock } from '@/services/files/files.utils';
import { FilesMarks } from './files-marks';
import { FilesPreviewFrame } from './files-preview-frame';
import type { FileHit, FileItem, FilePassage } from '@repo/contracts/universal';

interface FilesPreviewAudioProps {
  file: FileItem
  hit: FileHit | undefined
  passage: FilePassage | undefined
  passages: FilePassage[]
}

export function FilesPreviewAudio({ file, hit, passage, passages }: FilesPreviewAudioProps) {
  const last = passages.at(-1)?.location.time_end_ms ?? 0;
  const duration = file.duration_ms ?? last;
  const start = passage?.location.time_start_ms ?? 0;
  const end = passage?.location.time_end_ms ?? start;
  const half = duration / FILES.bars / 2;

  return (
    <FilesPreviewFrame className="flex flex-col justify-between bg-zinc-900 p-5 text-white">
      <p className="line-clamp-4 shrink-0 text-base font-medium">
        {passage ? (
          <FilesMarks
            hit={hit}
            room={FILES.rooms.audio}
            surface="dark"
            text={passage.text}
          />
        ) : null}
      </p>
      <div className="flex flex-col gap-1.5">
        <div aria-hidden="true" className="flex h-14 items-center gap-0.5">
          {filesBars({ passages, duration }).map((bar) => {
            const tone = match(bar.at)
              .when((at) => hit !== undefined && at + half >= start && at - half <= end, () => 'bg-blue-400')
              .when((at) => at < start, () => 'bg-white/45')
              .otherwise(() => 'bg-white/25');

            return (
              <span
                className={cn('flex-1 rounded-full', tone)}
                key={bar.position}
                style={{ height: `${String(8 + bar.amount * 92)}%` }}
              />
            );
          })}
        </div>
        <div className="flex justify-between text-xs text-white/70 tabular-nums">
          <span>{filesClock(start)}</span>
          <span>{filesClock(duration)}</span>
        </div>
      </div>
    </FilesPreviewFrame>
  );
}
