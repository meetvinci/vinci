import { cn } from '@repo/ui/cn';
import { filesLines } from '@/services/files/files.utils';
import { FilesMarks } from './files-marks';
import { FilesReaderSource } from './files-reader-source';
import type { FileDetail, FileHit, FilePassage } from '@repo/contracts/universal';

interface FilesReaderLinesProps {
  file: FileDetail
  hits: FileHit[]
  passages: FilePassage[]
  passageId: string | undefined
}

export function FilesReaderLines({ file, hits, passages, passageId }: FilesReaderLinesProps) {
  return (
    <div className="mx-auto max-w-4xl overflow-hidden rounded-xs bg-zinc-900 py-4 font-mono text-xs leading-relaxed text-zinc-200">
      {passages.map((passage) => {
        const hit = hits.find((candidate) => candidate.id === passage.id);

        return (
          <div
            className={cn(passage.id === passageId && 'bg-white/8')}
            data-passage={passage.id}
            key={passage.id}
          >
            {file.value_sources.filter((source) => source.passage_id === passage.id).map((source) => <div className="flex px-4 py-1" key={source.id}><FilesReaderSource source={source} /></div>)}
            {filesLines(passage).map((line) => (
              <div className="flex pr-4" key={line.number}>
                <span className="w-14 shrink-0 pr-4 text-right text-white/50 tabular-nums select-none">{line.number}</span>
                <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">
                  <FilesMarks
                    from={line.from}
                    hit={hit}
                    surface="dark"
                    text={passage.text}
                    to={line.to}
                  />
                </span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
