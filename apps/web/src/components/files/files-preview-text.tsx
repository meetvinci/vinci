import { cn } from '@repo/ui/cn';
import { FILES } from '@/services/files/files.constants';
import { filesStem } from '@/services/files/files.utils';
import { FilesMarks } from './files-marks';
import { FilesPreviewFrame } from './files-preview-frame';
import type { FileHit, FileItem, FilePassage } from '@repo/contracts/universal';

interface FilesPreviewTextProps {
  file: FileItem
  hit: FileHit | undefined
  passages: FilePassage[]
  variant: 'web' | 'text'
}

export function FilesPreviewText({ file, hit, passages, variant }: FilesPreviewTextProps) {
  const isWeb = variant === 'web';

  return (
    <FilesPreviewFrame className="flex flex-col bg-white text-zinc-800">
      {isWeb ? (
        <div className="flex shrink-0 items-center gap-1 bg-zinc-100 px-2.5 py-1.5">
          {[0, 1, 2].map((dot) => <span className="size-1.5 rounded-full bg-black/15" key={dot} />)}
          <span className="ml-2 flex-1 truncate rounded-xs bg-white px-2 py-0.5 text-xs text-zinc-500">{file.name}</span>
        </div>
      ) : null}
      <div className={cn('flex min-h-0 flex-1 flex-col gap-3 overflow-hidden', isWeb ? 'px-9 py-5' : 'p-8')}>
        {hit || isWeb ? null : <p className="shrink-0 text-xl leading-tight font-semibold tracking-tight">{filesStem(file.name)}</p>}
        {passages.map((passage, index) => (
          <div className="flex shrink-0 flex-col gap-1.5" key={passage.id}>
            {passage.heading ? <p className={cn('font-semibold text-balance', isWeb && index === 0 ? 'text-xl leading-tight tracking-tight' : 'text-sm')}>{passage.heading}</p> : null}
            <p className="text-sm leading-relaxed whitespace-pre-line">
              <FilesMarks
                hit={passage.id === hit?.id ? hit : undefined}
                room={FILES.rooms.text}
                surface="paper"
                text={passage.text}
              />
            </p>
          </div>
        ))}
      </div>
    </FilesPreviewFrame>
  );
}
