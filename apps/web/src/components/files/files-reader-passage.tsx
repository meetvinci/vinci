import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { filesPlace } from '@/services/files/files.utils';
import { FilesMarks } from './files-marks';
import { FilesReaderSource } from './files-reader-source';
import type { FileDetail, FileHit, FilePassage } from '@repo/contracts/universal';

interface FilesReaderPassageProps {
  file: FileDetail
  item: FilePassage
  hits: FileHit[]
  passageId: string | undefined
  onPassage: (passageId: string) => void
}

export function FilesReaderPassage({ file, item, hits, passageId, onPassage }: FilesReaderPassageProps) {
  const isActive = item.id === passageId;

  return (
    <div
      aria-current={isActive ? 'true' : undefined}
      className={cn('flex flex-col items-start gap-1 rounded-lg p-3 text-sm', isActive ? 'bg-background shadow-xs' : 'hover:bg-background/60')}
      data-passage={item.id}
    >
      <Button
        className="-ml-2"
        size="xs"
        variant="quiet"
        onClick={() => onPassage(item.id)}
      >{filesPlace({ file, passage: item })}</Button>
      <p className="text-foreground"><FilesMarks hit={hits.find((hit) => hit.id === item.id)} text={item.text} /></p>
      {file.value_sources.filter((source) => source.passage_id === item.id).map((source) => <FilesReaderSource key={source.id} source={source} />)}
    </div>
  );
}
