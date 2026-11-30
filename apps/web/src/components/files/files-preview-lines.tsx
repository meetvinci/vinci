import { cn } from '@repo/ui/cn';
import { FILES } from '@/services/files/files.constants';
import { filesLines } from '@/services/files/files.utils';
import { FilesMarks } from './files-marks';
import { FilesPreviewFrame } from './files-preview-frame';
import type { FileHit, FilePassage } from '@repo/contracts/universal';

interface FilesPreviewLinesProps {
  hit: FileHit | undefined
  passage: FilePassage
}

export function FilesPreviewLines({ hit, passage }: FilesPreviewLinesProps) {
  const lines = filesLines(passage).map((line) => ({ ...line, isMarked: hit?.ranges.some(([start, end]) => start < line.to && end > line.from) ?? false }));
  const first = Math.max(0, lines.findIndex((line) => line.isMarked) - 2);
  const words = hit?.closeness === 'words' ? hit : undefined;

  return (
    <FilesPreviewFrame className="bg-zinc-900 py-4 font-mono text-xs leading-loose text-zinc-200">
      {lines.slice(first, first + FILES.dataLines).map((line) => (
        <div className={cn('flex pr-3', line.isMarked && !words && 'bg-blue-500/35')} key={line.number}>
          <span className="w-9 shrink-0 pr-2.5 text-right text-white/50 tabular-nums">{line.number}</span>
          <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">
            <FilesMarks
              from={line.from}
              hit={words}
              surface="dark"
              text={passage.text}
              to={line.to}
            />
          </span>
        </div>
      ))}
    </FilesPreviewFrame>
  );
}
