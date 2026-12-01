import { cn } from '@repo/ui/cn';
import { match } from 'ts-pattern';
import { filesSearchExcerpt, filesSearchSegments } from '@/services/files-search/files-search.utils';
import type { FileHit } from '@repo/contracts/universal';

interface FilesMarksProps {
  text: string
  hit: Pick<FileHit, 'ranges' | 'closeness'> | undefined
  from?: number
  to?: number
  room?: number
  surface?: 'theme' | 'paper' | 'dark'
}

export function FilesMarks({ text, hit, from = 0, to = text.length, room, surface = 'theme' }: FilesMarksProps) {
  if (!hit) {
    return text.slice(from, to);
  }

  const start = room === undefined ? from : filesSearchExcerpt({
    text,
    ranges: hit.ranges,
    room,
  });

  const tone = match({ surface, isWords: hit.closeness === 'words' })
    .with({ surface: 'theme', isWords: true }, () => 'bg-yellow-300/80 dark:bg-yellow-300/35')
    .with({ surface: 'theme', isWords: false }, () => 'bg-blue-300/45 text-foreground dark:bg-blue-400/30')
    .with({ surface: 'paper', isWords: true }, () => 'bg-yellow-300')
    .with({ surface: 'paper', isWords: false }, () => 'bg-blue-200')
    .with({ surface: 'dark', isWords: true }, () => 'bg-yellow-300 text-zinc-900')
    .with({ surface: 'dark', isWords: false }, () => 'bg-blue-300 text-zinc-900')
    .exhaustive();

  const segments = filesSearchSegments({
    text,
    ranges: hit.ranges,
    from: start,
    to,
  });

  return (
    <>
      {start > from ? '… ' : null}
      {segments.map((segment) => (segment.isMarked
        ? <mark className={cn('rounded-xs box-decoration-clone text-inherit', tone)} key={segment.key}>{segment.text}</mark>
        : segment.text))}
    </>
  );
}
