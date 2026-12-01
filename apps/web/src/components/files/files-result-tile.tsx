import { m } from '@repo/i18n/client';
import { filesSearchCarries, filesSearchIsMarked, filesSearchPlace } from '@/services/files-search/files-search.utils';
import IconCheck from '~icons/lucide/check';
import { FilesCloseness } from './files-closeness';
import { FilesIcon } from './files-icon';
import { FilesQuote } from './files-quote';
import { FilesResultLink } from './files-result-link';
import { FilesResultPreview } from './files-result-preview';
import type * as FilesTypes from '@/types/files.types';
import type { FileHit } from '@repo/contracts/universal';

interface FilesResultTileProps {
  tile: FilesTypes.FilesWallTile
  hidden: FileHit[]
}

export function FilesResultTile({ tile, hidden }: FilesResultTileProps) {
  const { file, hit, width, height } = tile;
  const place = filesSearchPlace({ file, hit });
  const source = hit.value_source;

  return (
    <figure className="flex min-w-0 flex-col gap-2" style={{ width }}>
      <div style={{ height }}><FilesResultPreview file={file} hit={hit} /></div>
      <figcaption className="flex min-w-0 flex-col gap-1">
        <FilesResultLink
          className="flex max-w-full min-w-0 items-center gap-1.5 self-start rounded-xs text-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          fileId={file.id}
          passageId={hit.id}
        >
          <FilesIcon className="size-3.5" kind={file.kind} />
          <span className="truncate" title={file.name}>{file.name}</span>
        </FilesResultLink>
        {filesSearchCarries({ file, hit }) ? null : (
          <FilesQuote
            className="line-clamp-4 text-sm leading-relaxed whitespace-pre-line"
            hit={hit}
            isMarked={filesSearchIsMarked({ file, hit })}
          />
        )}
        <span className="flex flex-wrap items-center justify-between gap-x-3 text-xs text-muted-foreground tabular-nums">
          <span className="max-w-full truncate" title={place}>{place}</span>
          <FilesCloseness closeness={hit.closeness} />
        </span>
        {source ? (
          <span className="flex items-center gap-1 text-xs text-foreground">
            <IconCheck aria-hidden="true" className="size-3 shrink-0" />
            <span className="truncate">{m.files_value({ field: m.files_value_entry({ entry: source.entry_name, field: source.field_label }), value: source.value_label })}</span>
          </span>
        ) : null}
        {hidden.length > 0 ? (
          <FilesResultLink
            className="self-start rounded-xs text-xs text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            fileId={file.id}
            passageId={hidden[0].id}
          >{m.files_tile_more({ count: hidden.length })}</FilesResultLink>
        ) : null}
      </figcaption>
    </figure>
  );
}
