import { cn } from '@repo/ui/cn';
import { match } from 'ts-pattern';
import IconAudio from '~icons/lucide/audio-lines';
import IconData from '~icons/lucide/braces';
import IconOther from '~icons/lucide/file';
import IconArchive from '~icons/lucide/file-archive';
import IconDocument from '~icons/lucide/file-text';
import IconWeb from '~icons/lucide/globe';
import IconImage from '~icons/lucide/image';
import IconEmail from '~icons/lucide/mail';
import IconSlides from '~icons/lucide/presentation';
import IconSheet from '~icons/lucide/sheet';
import IconVideo from '~icons/lucide/square-play';
import IconText from '~icons/lucide/text';
import type { FileKind } from '@repo/contracts/universal';

interface FilesIconProps {
  kind: FileKind
  className?: string
}

export function FilesIcon({ kind, className }: FilesIconProps) {
  const classes = cn('size-4 shrink-0 text-muted-foreground', className);

  return match(kind)
    .with('pdf', 'document', () => <IconDocument aria-hidden="true" className={classes} />)
    .with('slides', () => <IconSlides aria-hidden="true" className={classes} />)
    .with('sheet', () => <IconSheet aria-hidden="true" className={classes} />)
    .with('image', () => <IconImage aria-hidden="true" className={classes} />)
    .with('audio', () => <IconAudio aria-hidden="true" className={classes} />)
    .with('video', () => <IconVideo aria-hidden="true" className={classes} />)
    .with('email', () => <IconEmail aria-hidden="true" className={classes} />)
    .with('web', () => <IconWeb aria-hidden="true" className={classes} />)
    .with('text', () => <IconText aria-hidden="true" className={classes} />)
    .with('data', () => <IconData aria-hidden="true" className={classes} />)
    .with('archive', () => <IconArchive aria-hidden="true" className={classes} />)
    .with('other', () => <IconOther aria-hidden="true" className={classes} />)
    .exhaustive();
}
