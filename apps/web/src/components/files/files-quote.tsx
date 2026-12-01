import { cn } from '@repo/ui/cn';
import { FILES } from '@/services/files/files.constants';
import { FilesMarks } from './files-marks';
import type { FileHit } from '@repo/contracts/universal';

interface FilesQuoteProps {
  hit: FileHit
  isMarked?: boolean
  className?: string
}

export function FilesQuote({ hit, isMarked = true, className }: FilesQuoteProps) {
  return (
    <p className={cn('wrap-anywhere text-pretty', isMarked && hit.closeness !== 'words' && 'text-muted-foreground', className)}>
      {isMarked ? (
        <FilesMarks
          hit={hit}
          room={FILES.rooms.quote}
          text={hit.text}
        />
      ) : hit.text}
    </p>
  );
}
