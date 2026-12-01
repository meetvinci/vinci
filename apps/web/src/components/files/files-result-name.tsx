import { m } from '@repo/i18n/client';
import { filesSearchName } from '@/services/files-search/files-search.utils';
import { filesFacts, filesPageUrl } from '@/services/files/files.utils';
import { FilesIcon } from './files-icon';
import { FilesMarks } from './files-marks';
import { FilesResultLink } from './files-result-link';
import { FilesStatus } from './files-status';
import { FilesTag } from './files-tag';
import type { FileItem } from '@repo/contracts/universal';

interface FilesResultNameProps {
  file: FileItem
  query: string
  onSearch: (query: string) => void
}

export function FilesResultName({ file, query, onSearch }: FilesResultNameProps) {
  return (
    <article className="relative flex min-h-16 items-center gap-4 rounded-lg px-2 py-2 hover:bg-muted/60">
      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xs bg-muted">
        {file.cover ? (
          <img
            alt=""
            className="size-full object-cover object-top"
            loading="lazy"
            src={filesPageUrl({ fileId: file.id, page: file.cover.page })}
          />
        ) : <FilesIcon className="size-5" kind={file.kind} />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <FilesResultLink
          isTile
          aria-label={m.files_open({ name: file.name })}
          className="truncate text-sm font-medium text-foreground outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
          fileId={file.id}
          passageId={undefined}
        >
          <FilesMarks hit={{ closeness: 'words', ranges: filesSearchName({ name: file.name, query }) }} text={file.name} />
        </FilesResultLink>
        <span className="truncate text-xs text-muted-foreground">{filesFacts(file)}</span>
        {file.status === 'ready' ? null : <span className="relative"><FilesStatus file={file} /></span>}
      </div>
      <span className="relative flex max-w-2/5 flex-wrap justify-end gap-1 max-sm:hidden">
        {file.tags.map((tag) => (
          <FilesTag
            key={tag}
            tag={tag}
            onSearch={onSearch}
          />
        ))}
      </span>
    </article>
  );
}
