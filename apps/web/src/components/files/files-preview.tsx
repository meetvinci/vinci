import { match, P } from 'ts-pattern';
import { filesSearchIsRendered } from '@/services/files-search/files-search.utils';
import { filesHasPages, filesPageOf } from '@/services/files/files.utils';
import { FilesPreviewAudio } from './files-preview-audio';
import { FilesPreviewBlank } from './files-preview-blank';
import { FilesPreviewEmail } from './files-preview-email';
import { FilesPreviewLines } from './files-preview-lines';
import { FilesPreviewPage } from './files-preview-page';
import { FilesPreviewSheet } from './files-preview-sheet';
import { FilesPreviewText } from './files-preview-text';
import { FilesPreviewVideo } from './files-preview-video';
import type { FileHit, FileItem, FilePassage } from '@repo/contracts/universal';

interface FilesPreviewProps {
  file: FileItem
  hit?: FileHit
  passages?: FilePassage[]
  page?: number
  fit?: 'whole' | 'crop'
}

export function FilesPreview({ file, hit, passages = [], page, fit = 'whole' }: FilesPreviewProps) {
  const shown = hit ? [...hit.context, hit] : passages;
  const first = hit ?? passages.at(0);
  const number = page ?? (hit && filesPageOf(hit)) ?? file.cover?.page ?? 1;

  return match({
    kind: file.kind,
    hasPages: filesHasPages(file) && (file.kind === 'video' || filesSearchIsRendered({ file, page: number })),
    first,
  })
    .with({ kind: 'video', hasPages: true }, () => (
      <FilesPreviewVideo
        file={file}
        hit={hit}
        page={number}
      />
    ))
    .with({ hasPages: true }, ({ kind }) => (
      <FilesPreviewPage
        file={file}
        fit={kind === 'image' || kind === 'slides' ? 'whole' : fit}
        hit={hit}
        page={number}
      />
    ))
    .with({ kind: 'audio' }, () => (
      <FilesPreviewAudio
        file={file}
        hit={hit}
        passage={first}
        passages={passages.length > 0 ? passages : shown}
      />
    ))
    .with({ first: undefined }, () => <FilesPreviewBlank file={file} />)
    .with({ kind: 'sheet' }, () => <FilesPreviewSheet hit={hit} passages={shown} />)
    .with({ kind: 'email' }, () => <FilesPreviewEmail hit={hit} passages={passages} />)
    .with({ kind: 'data', first: P.nonNullable }, ({ first: passage }) => <FilesPreviewLines hit={hit} passage={passage} />)
    .otherwise(({ kind }) => (
      <FilesPreviewText
        file={file}
        hit={hit}
        passages={hit ? [hit, ...hit.context.filter((passage) => passage.ordinal > hit.ordinal)] : passages}
        variant={kind === 'web' ? 'web' : 'text'}
      />
    ));
}
