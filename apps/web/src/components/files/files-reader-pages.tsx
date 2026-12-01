import { m } from '@repo/i18n/client';
import { cn } from '@repo/ui/cn';
import { match } from 'ts-pattern';
import { filesContentUrl, filesPages, filesPageUrl } from '@/services/files/files.utils';
import { FilesPreviewMarks } from './files-preview-marks';
import { FilesReaderSource } from './files-reader-source';
import type { FileDetail, FileHit } from '@repo/contracts/universal';

interface FilesReaderPagesProps {
  file: FileDetail
  hits: FileHit[]
  passageId: string | undefined
}

export function FilesReaderPages({ file, hits, passageId }: FilesReaderPagesProps) {
  const count = filesPages(file);

  return (
    <div className={cn('mx-auto flex flex-col gap-4', file.kind === 'slides' ? 'max-w-4xl' : 'max-w-3xl')}>
      {Array.from({ length: count }, (_, index) => {
        const page = index + 1;
        const sources = file.value_sources.filter((source) => source.page === page);

        return (
          <figure
            className="relative scroll-mt-5"
            data-page={page}
            key={page}
          >
            <div className="relative overflow-hidden rounded-xs bg-white border border-black/15 shadow-xs dark:border-white/10">
              <img
                alt={m.files_page_alt({ name: file.name, page })}
                className="block h-auto w-full"
                decoding="async"
                height={file.cover?.height}
                loading={page <= 2 ? 'eager' : 'lazy'}
                src={filesPageUrl({ fileId: file.id, page })}
                width={file.cover?.width}
              />
              {hits.map((hit) => (
                <FilesPreviewMarks
                  isQuiet={passageId !== undefined && hit.id !== passageId}
                  isWords={hit.closeness === 'words'}
                  key={hit.id}
                  marks={hit.marks.filter((mark) => mark.page === page)}
                  passageId={hit.id}
                  surface={file.kind === 'image' || file.kind === 'slides' ? 'picture' : 'paper'}
                />
              ))}
            </div>
            {sources.length > 0 ? (
              <div className="absolute top-2 right-2 flex max-w-2/3 flex-col items-end gap-1">
                {sources.map((source) => <FilesReaderSource key={source.id} source={source} />)}
              </div>
            ) : null}
            {count > 1 ? (
              <figcaption className="pt-1.5 text-center text-xs text-muted-foreground tabular-nums">
                {match(file.kind)
                  .with('slides', () => m.files_place_slide({ slide: page }))
                  .otherwise(() => m.files_place_page({ page }))}
              </figcaption>
            ) : null}
          </figure>
        );
      })}
      {(file.page_count ?? 0) > count ? (
        <p className="py-2 text-center text-sm text-muted-foreground">
          {m.files_pages_more({ count })}
          {' '}
          <a
            className="text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            download={file.name}
            href={filesContentUrl({ fileId: file.id, isInline: false })}
          >{m.files_download()}</a>
        </p>
      ) : null}
    </div>
  );
}
