import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { Skeleton } from '@repo/ui/skeleton';
import { useEffect, useRef } from 'react';
import { match, P } from 'ts-pattern';
import { DataModelProblem } from '@/components/data-model/data-model-problem';
import { DataModelSheetMore } from '@/components/data-model/data-model-sheet-more';
import { useFilesPassage } from '@/hooks/use-files-passage';
import { filesContentUrl, filesHasPages, filesPageOf, filesStatusText } from '@/services/files/files.utils';
import IconDownload from '~icons/lucide/download';
import { FilesReaderLines } from './files-reader-lines';
import { FilesReaderMedia } from './files-reader-media';
import { FilesReaderPages } from './files-reader-pages';
import { FilesReaderPaper } from './files-reader-paper';
import { FilesReaderPassage } from './files-reader-passage';
import { FilesReaderSheet } from './files-reader-sheet';
import { FilesStatus } from './files-status';
import type { FileDetail, FileHit } from '@repo/contracts/universal';

interface FilesReaderProps {
  file: FileDetail
  hits: FileHit[]
  passageId: string | undefined
  className?: string
  onPassage: (passageId: string) => void
}

export function FilesReader({ file, hits, passageId, className, onPassage }: FilesReaderProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const hasPages = filesHasPages(file);
  const isPaged = hasPages && file.kind !== 'image' && file.kind !== 'video';

  const known = hits.find((hit) => hit.id === passageId)?.page
    ?? file.value_sources.find((source) => source.passage_id === passageId)?.page;

  const { passages, passage, isLooking, list } = useFilesPassage({
    file,
    passageId: isPaged && known ? undefined : passageId,
    isWhole: file.kind === 'audio' || file.kind === 'video',
  });

  const page = known ?? (passage && filesPageOf(passage));
  const hasMark = hits.some((hit) => hit.id === passageId && hit.marks.length > 0);

  const target = match({
    isPaged,
    page,
    passage,
  })
    .with({ isPaged: true, page: P.number }, ({ page: number }) => `[data-page="${String(number)}"]`)
    .with({ isPaged: false, passage: P.nonNullable }, ({ passage: found }) => `[data-passage="${found.id}"]`)
    .otherwise(() => null);

  useEffect(() => {
    if (target === null) {
      return;
    }

    const container = scroller.current;
    const node = container?.querySelector(`[data-mark="${passageId ?? ''}"]`) ?? container?.querySelector(target);

    node?.scrollIntoView({
      block: isPaged && !node.matches('[data-mark]') ? 'start' : 'center',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [target, isPaged, passageId, hasMark]);

  const shared = { file, hits, passages, passageId };

  return (
    <div className={cn('min-h-0 min-w-0 flex-1 overflow-y-auto bg-muted/50 p-5 max-sm:p-3', className)} ref={scroller}>
      {match({
        kind: file.kind,
        isPaged,
        hasPages,
        hasPassages: passages.length > 0,
        isLooking,
      })
        .with({ kind: P.union('audio', 'video'), isLooking: true }, () => <Skeleton className="mx-auto aspect-video w-full max-w-3xl" />)
        .with({ kind: P.union('audio', 'video') }, () => <FilesReaderMedia {...shared} onPassage={onPassage} />)
        .with({ kind: 'image', hasPages: true }, () => (
          <div className="mx-auto flex max-w-3xl flex-col gap-4">
            <FilesReaderPages {...shared} />
            <div className="flex flex-col gap-1">
              {passages.map((item) => (
                <FilesReaderPassage
                  item={item}
                  key={item.id}
                  {...shared}
                  onPassage={onPassage}
                />
              ))}
            </div>
          </div>
        ))
        .with({ isPaged: true }, () => <FilesReaderPages {...shared} />)
        .with({ hasPassages: false, isLooking: true }, () => <Skeleton className="mx-auto h-96 w-full max-w-3xl" />)
        .with({ hasPassages: false }, () => (
          <div className="mx-auto flex h-full max-w-sm flex-col items-center justify-center gap-3 text-center">
            {filesStatusText(file) === '' ? <p className="text-sm text-muted-foreground">{m.files_no_preview()}</p> : <FilesStatus file={file} variant="block" />}
            <Button
              render={(
                <a
                  download
                  aria-label={m.files_download()}
                  href={filesContentUrl({ fileId: file.id, isInline: false })}
                />
              )}
              size="sm"
              variant="outline"
            >
              <IconDownload />
              {m.files_download()}
            </Button>
          </div>
        ))
        .with({ kind: 'sheet' }, () => <FilesReaderSheet {...shared} />)
        .with({ kind: 'data' }, () => <FilesReaderLines {...shared} />)
        .otherwise(() => <FilesReaderPaper {...shared} />)}
      {list.isError ? (
        <DataModelProblem
          error={list.error}
          failed={m.files_load_one_failed()}
          onRetry={() => void list.refetch()}
        />
      ) : null}
      {isPaged ? null : (
        <div className="mx-auto max-w-3xl">
          <DataModelSheetMore
            hasMore={list.hasNextPage}
            isLoading={list.isFetchingNextPage}
            onLoadMore={() => void list.fetchNextPage()}
          />
        </div>
      )}
    </div>
  );
}
