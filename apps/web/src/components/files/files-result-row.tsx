import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useState } from 'react';
import { filesSearchCarries, filesSearchIsMarked, filesSearchPlace } from '@/services/files-search/files-search.utils';
import { FILES } from '@/services/files/files.constants';
import { filesAspect, filesFacts, filesHasPages, filesStem } from '@/services/files/files.utils';
import { FilesCloseness } from './files-closeness';
import { FilesIcon } from './files-icon';
import { FilesQuote } from './files-quote';
import { FilesResultActions } from './files-result-actions';
import { FilesResultFacts } from './files-result-facts';
import { FilesResultLink } from './files-result-link';
import { FilesResultPreview } from './files-result-preview';
import { FilesStatus } from './files-status';
import type { FileHit, FileItem } from '@repo/contracts/universal';

interface FilesResultRowProps {
  file: FileItem
  hits: FileHit[]
  onSearch: (query: string) => void
}

export function FilesResultRow({ file, hits, onSearch }: FilesResultRowProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const [isAll, setIsAll] = useState(false);
  const lead = hits.find((hit) => hit.id === picked) ?? hits.at(0);

  if (!lead) {
    return null;
  }

  const others = hits.filter((hit) => hit !== lead);
  const hidden = others.length - FILES.othersShown;
  const aspect = filesAspect({ file, isCrop: true });
  const isWide = aspect === FILES.aspects.crop && filesHasPages(file);
  const stem = filesStem(file.name);

  return (
    <article aria-label={file.name} className="grid grid-cols-[minmax(0,6fr)_minmax(0,5fr)] gap-x-10 gap-y-5 pb-14 max-lg:grid-cols-1">
      <div className="min-w-0 self-start lg:sticky lg:top-5">
        <div style={{ aspectRatio: aspect, maxHeight: FILES.listHeight, width: isWide ? '100%' : `min(100%, ${String(FILES.listHeight * aspect)}px)` }}>
          <FilesResultPreview file={file} hit={lead} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <header className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted"><FilesIcon className="size-4.5" kind={file.kind} /></span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-base leading-snug font-semibold text-balance wrap-anywhere text-foreground">
              <FilesResultLink
                className="rounded-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                fileId={file.id}
                passageId={lead.id}
              >
                {stem}
                <span className="font-normal text-muted-foreground">{file.name.slice(stem.length)}</span>
              </FilesResultLink>
            </h2>
            <p className="text-sm text-muted-foreground">{filesFacts(file)}</p>
            {file.status === 'ready' ? null : <FilesStatus file={file} variant="block" />}
          </div>
        </header>
        {filesSearchCarries({ file, hit: lead }) ? null : (
          <FilesQuote
            className="text-lg leading-relaxed whitespace-pre-line"
            hit={lead}
            isMarked={filesSearchIsMarked({ file, hit: lead })}
          />
        )}
        <FilesResultFacts
          file={file}
          hit={lead}
          onSearch={onSearch}
        />
        {others.length > 0 ? (
          <section className="flex flex-col gap-1">
            <h3 className="text-sm font-medium text-foreground">{m.files_others({ count: others.length })}</h3>
            {(isAll ? others : others.slice(0, FILES.othersShown)).map((hit) => (
              <button
                className="-mx-2.5 grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-4 rounded-lg px-2.5 py-2 text-left outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
                key={hit.id}
                type="button"
                onClick={() => setPicked(hit.id)}
              >
                <span className="flex min-w-0 flex-col gap-1 text-sm wrap-anywhere text-muted-foreground tabular-nums">
                  {filesSearchPlace({ file, hit })}
                  <FilesCloseness closeness={hit.closeness} />
                </span>
                <FilesQuote className="line-clamp-3 text-sm leading-relaxed" hit={hit} />
              </button>
            ))}
            {hidden > 0 ? (
              <Button
                aria-expanded={isAll}
                className="-ml-2 self-start"
                size="xs"
                variant="quiet"
                onClick={() => setIsAll(!isAll)}
              >{isAll ? m.files_others_hide() : m.files_others_show({ count: hidden })}</Button>
            ) : null}
          </section>
        ) : null}
        <FilesResultActions file={file} hit={lead} />
      </div>
    </article>
  );
}
