import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { LAYOUT_SHORTCUT_OVERLAYS } from '@repo/ui/layout.constants';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { match, P } from 'ts-pattern';
import { DataModelProblem } from '@/components/data-model/data-model-problem';
import { dataModelIsMissing } from '@/services/data-model/data-model.utils';
import { filesDetailQuery } from '@/services/files/files.client';
import IconArrowLeft from '~icons/lucide/arrow-left';
import IconPrevious from '~icons/lucide/chevron-left';
import IconNext from '~icons/lucide/chevron-right';
import IconDetails from '~icons/lucide/info';
import { FilesDetails } from './files-details';
import { FilesIcon } from './files-icon';
import { FilesName } from './files-name';
import { FilesReader } from './files-reader';
import type { FileHit, FileItem } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface FilesViewerProps {
  fileId: string
  passageId?: string
  hits?: FileHit[]
  back: string
  steps?: 'files' | 'matches'
  position: string | null
  isDetails: boolean
  hasPrevious: boolean
  hasNext: boolean
  onBack: () => void
  onStep: (direction: -1 | 1) => void
  onDetails: () => void
  onPassage: (passageId: string) => void
  onTrash: (file: FileItem) => void
  onSearch: (query: string) => void
  children?: ReactNode
}

export function FilesViewer(props: FilesViewerProps) {
  const { fileId, passageId, hits = [], back, steps = 'files', position, isDetails, hasPrevious, hasNext, children } = props;
  const { onBack, onStep, onDetails, onPassage, onTrash, onSearch } = props;
  const leave = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element>(null);
  const detail = useQuery(filesDetailQuery({ fileId }));
  const previous = steps === 'files' ? m.files_previous() : m.files_previous_match();
  const next = steps === 'files' ? m.files_next() : m.files_next_match();
  const isBusy = (event: KeyboardEvent) => event.defaultPrevented || document.querySelector(`${LAYOUT_SHORTCUT_OVERLAYS}, [role=alertdialog]`) !== null;
  const stepping = { ignoreEventWhen: (event: KeyboardEvent) => isBusy(event) || event.target instanceof HTMLMediaElement };

  useHotkeys('left', () => hasPrevious && onStep(-1), stepping);
  useHotkeys('right', () => hasNext && onStep(1), stepping);
  useHotkeys('escape', onBack, { ignoreEventWhen: isBusy });

  useEffect(() => {
    opener.current ??= document.activeElement;

    if (opener.current !== document.body) {
      leave.current?.focus({ preventScroll: true });
    }

    return () => {
      if (opener.current instanceof HTMLElement) {
        opener.current.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <article aria-label={detail.data?.name ?? m.files_title()} className="absolute inset-0 z-40 flex min-w-0 flex-col bg-background">
      <header className="flex h-11 shrink-0 items-center gap-1.5 border-b pr-2 pl-3">
        <Button
          aria-label={m.files_back({ place: back })}
          className="-ml-1.5 shrink-0"
          ref={leave}
          size="sm"
          variant="ghost"
          onClick={onBack}
        >
          <IconArrowLeft className="size-4 text-muted-foreground" />
          <span className="max-sm:hidden">{back}</span>
        </Button>
        {detail.data ? (
          <>
            <FilesIcon kind={detail.data.kind} />
            <div className="min-w-0 flex-1"><FilesName file={detail.data} key={detail.data.id} /></div>
          </>
        ) : <span className="flex-1" />}
        {position === null ? null : <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{position}</span>}
        <Button
          aria-label={previous}
          disabled={!hasPrevious}
          size="icon-xs"
          title={previous}
          variant="quiet"
          onClick={() => onStep(-1)}
        ><IconPrevious /></Button>
        <Button
          aria-label={next}
          disabled={!hasNext}
          size="icon-xs"
          title={next}
          variant="quiet"
          onClick={() => onStep(1)}
        ><IconNext /></Button>
        <Button
          aria-label={m.files_details()}
          aria-pressed={isDetails}
          className="lg:hidden"
          size="icon-xs"
          title={m.files_details()}
          variant={isDetails ? 'selected' : 'quiet'}
          onClick={onDetails}
        ><IconDetails /></Button>
      </header>
      {match(detail)
        .with({ data: P.nonNullable }, ({ data }) => (
          <div className="flex min-h-0 flex-1">
            <FilesReader
              className={cn(isDetails && 'max-lg:hidden')}
              file={data}
              hits={hits}
              key={data.id}
              passageId={passageId}
              onPassage={onPassage}
            />
            <aside aria-label={m.files_details()} className={cn('overflow-y-auto p-4 lg:w-88 lg:shrink-0 lg:border-l', isDetails ? 'max-lg:flex-1' : 'max-lg:hidden')}>
              <FilesDetails
                file={data}
                onPassage={onPassage}
                onSearch={onSearch}
                onTrash={() => onTrash(data)}
              />
            </aside>
          </div>
        ))
        .with({ error: P.when(dataModelIsMissing) }, () => (
          <div className="flex flex-col items-start gap-2 p-4">
            <p className="text-sm text-foreground">{m.files_missing()}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={onBack}
            >{m.ui_close()}</Button>
          </div>
        ))
        .with({ error: P.nonNullable }, ({ error, refetch }) => (
          <DataModelProblem
            error={error}
            failed={m.files_load_one_failed()}
            onRetry={() => void refetch()}
          />
        ))
        .otherwise(() => (
          <div aria-busy="true" className="flex min-h-0 flex-1">
            <div className="flex flex-1 justify-center bg-muted/50 p-5"><Skeleton className="aspect-3/4 h-fit w-full max-w-3xl" /></div>
            <div className="flex w-88 flex-col gap-3 border-l p-4 max-lg:hidden">
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-48" />
            </div>
          </div>
        ))}
      {children}
    </article>
  );
}
