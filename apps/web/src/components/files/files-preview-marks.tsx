import { cn } from '@repo/ui/cn';
import { match } from 'ts-pattern';
import type { FileMark } from '@repo/contracts/universal';

interface FilesPreviewMarksProps {
  marks: FileMark[]
  isWords: boolean
  passageId?: string
  isQuiet?: boolean
  surface: 'paper' | 'picture'
}

export function FilesPreviewMarks({ marks, isWords, passageId, isQuiet = false, surface }: FilesPreviewMarksProps) {
  const tone = match({ surface, isWords })
    .with({ surface: 'paper', isWords: true }, () => 'bg-yellow-300/80 mix-blend-multiply')
    .with({ surface: 'paper', isWords: false }, () => 'bg-blue-300/60 mix-blend-multiply')
    .with({ surface: 'picture', isWords: true }, () => 'bg-yellow-300/30 outline-2 outline-yellow-400')
    .with({ surface: 'picture', isWords: false }, () => 'bg-blue-400/25 outline-2 outline-blue-500')
    .exhaustive();

  return marks.map((mark) => (
    <span
      aria-hidden="true"
      className={cn('pointer-events-none absolute rounded-xs', tone, isQuiet && 'opacity-40')}
      data-mark={passageId}
      key={`${String(mark.x)}:${String(mark.y)}`}
      style={{
        left: `${String(mark.x * 100)}%`,
        top: `${String(mark.y * 100)}%`,
        width: `${String(mark.w * 100)}%`,
        height: `${String(mark.h * 100)}%`,
      }}
    />
  ));
}
