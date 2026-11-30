import { fileLayout } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { cn } from '@repo/ui/cn';
import { LAYOUT_SHORTCUT_OVERLAYS } from '@repo/ui/layout.constants';
import { useEffect, useRef } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { match, P } from 'ts-pattern';
import { DataModelProblem } from '@/components/data-model/data-model-problem';
import { useFilesResults } from '@/hooks/use-files-results';
import { useFilesSearch } from '@/hooks/use-files-search';
import { useFilesStored } from '@/hooks/use-files-stored';
import { filesSearchWalk } from '@/services/files-search/files-search.utils';
import { FILES } from '@/services/files/files.constants';
import { FilesRecents } from './files-recents';
import { FilesResultName } from './files-result-name';
import { FilesResultRow } from './files-result-row';
import { FilesResultWall } from './files-result-wall';
import { FilesResultsChips } from './files-results-chips';
import { FilesResultsCoverage } from './files-results-coverage';
import { FilesResultsFilter } from './files-results-filter';
import { FilesResultsLayout } from './files-results-layout';
import { FilesResultsNone } from './files-results-none';
import { FilesResultsSkeleton } from './files-results-skeleton';
import { FilesSearchField } from './files-search-field';
import { FilesUploadButton } from './files-upload-button';
import type * as FilesTypes from '@/types/files.types';
import type { FileLayout, FileResultsSearch } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface FilesResultsProps {
  params: FileResultsSearch
  isCovered: boolean
  onChange: (change: FileResultsSearch) => void
  onBack: () => void
  children: ReactNode
}

export function FilesResults({ params, isCovered, onChange, onBack, children }: FilesResultsProps) {
  const body = useRef<HTMLDivElement>(null);
  const { search, remember } = useFilesSearch();
  const { stored, save } = useFilesStored(FILES.layoutKey);
  const found = useFilesResults(params);
  const { results, coverage, isDimmed } = found;
  const layout = params.layout ?? fileLayout.safeParse(stored).data ?? 'list';
  const query = params.q ?? '';
  const withHits = results.filter(({ hits }) => hits.length > 0);
  const named = results.filter(({ hits }) => hits.length === 0);
  const isFar = withHits.length > 0 && withHits.every(({ hits }) => hits.every((hit) => hit.closeness === 'less_close'));

  const options = {
    enabled: !isCovered,
    ignoreEventWhen: (event: KeyboardEvent) => event.defaultPrevented || document.querySelector(`${LAYOUT_SHORTCUT_OVERLAYS}, [role=alertdialog]`) !== null,
  };

  const changeLayout = (next: FileLayout) => {
    save(next);
    onChange({ layout: next });
  };

  const walk = (event: KeyboardEvent, key: string) => {
    const tiles = body.current ? [...body.current.querySelectorAll<HTMLElement>('[data-tile]')] : [];
    const tile = filesSearchWalk({ tiles, key });

    event.preventDefault();
    tile?.focus({ preventScroll: true });
    tile?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  useHotkeys('v', () => changeLayout(layout === 'list' ? 'wall' : 'list'), options);
  useHotkeys('escape', onBack, options);
  useHotkeys('down', (event) => walk(event, 'down'), { ...options, enableOnFormTags: ['INPUT'] });
  useHotkeys('up', (event) => walk(event, 'up'), options);
  useHotkeys('left', (event) => walk(event, 'left'), options);
  useHotkeys('right', (event) => walk(event, 'right'), options);

  const { q, tag, kind, added_after: after, added_before: before, status } = params;

  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [q, tag, kind, after, before, status]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col" inert={isCovered}>
        <div className="flex shrink-0 items-center gap-2 border-b px-5 py-3">
          <FilesSearchField
            query={query}
            onClear={() => onChange({ q: undefined })}
            onSearch={(text, next) => {
              remember(text);
              onChange({ ...next, status: undefined });
            }}
            onType={(next) => onChange({ ...next, status: undefined })}
          />
          <FilesResultsFilter params={params} onChange={onChange} />
          <FilesUploadButton />
        </div>
        <div className="min-h-0 flex-1 scroll-p-5 overflow-y-auto px-5 pb-28" ref={body}>
          <header className="flex flex-col gap-2 pt-5 pb-6">
            <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-balance wrap-anywhere text-foreground">{q ?? (found.isIdle ? m.files_search() : m.files_title())}</h1>
              {withHits.length > 0 || found.isPending ? <FilesResultsLayout layout={layout} onLayout={changeLayout} /> : null}
            </div>
            <FilesResultsChips params={params} onChange={onChange} />
            {match(found)
              .with({ isIdle: true }, () => <p className="text-sm text-muted-foreground">{m.files_search_hint()}</p>)
              .with({ error: P.nonNullable }, () => null)
              .with({ isPending: true }, () => <p aria-live="polite" className="text-xs text-muted-foreground">{m.files_search_busy()}</p>)
              .otherwise(() => <FilesResultsCoverage coverage={coverage} results={results} />)}
            {isFar ? <p className="text-sm text-muted-foreground">{m.files_nothing_close()}</p> : null}
          </header>
          <div aria-busy={isDimmed} className={cn('transition-opacity motion-reduce:transition-none', isDimmed && 'opacity-60')}>
            {match(found)
              .with({ isIdle: true }, () => <FilesRecents />)
              .with({ error: P.nonNullable }, ({ error, refetch }) => (
                <DataModelProblem
                  error={error}
                  failed={m.files_search_failed()}
                  onRetry={() => void refetch()}
                />
              ))
              .with({ isPending: true }, () => <FilesResultsSkeleton layout={layout} />)
              .with({ results: [] }, () => <FilesResultsNone params={params} onChange={onChange} />)
              .otherwise(() => (
                <>
                  <FilesResultsHits
                    layout={layout}
                    results={withHits}
                    onSearch={search}
                  />
                  {named.length > 0 ? (
                    <div className={cn('-mx-2 flex flex-col', withHits.length > 0 && 'pt-7')}>
                      {named.map(({ file }) => (
                        <FilesResultName
                          file={file}
                          key={file.id}
                          query={query}
                          onSearch={search}
                        />
                      ))}
                    </div>
                  ) : null}
                </>
              ))}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

interface FilesResultsHitsProps {
  layout: FileLayout
  results: FilesTypes.FilesResult[]
  onSearch: (query: string) => void
}

function FilesResultsHits({ layout, results, onSearch }: FilesResultsHitsProps) {
  return match(layout)
    .with('list', () => results.map(({ file, hits }) => (
      <FilesResultRow
        file={file}
        hits={hits}
        key={file.id}
        onSearch={onSearch}
      />
    )))
    .with('wall', () => <FilesResultWall results={results} />)
    .exhaustive();
}
