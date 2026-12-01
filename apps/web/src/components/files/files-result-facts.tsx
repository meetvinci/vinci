import { m } from '@repo/i18n/client';
import { filesSearchSource, filesSearchWhere } from '@/services/files-search/files-search.utils';
import { filesDay } from '@/services/files/files.utils';
import { FilesCloseness } from './files-closeness';
import { FilesResultFact } from './files-result-fact';
import { FilesTag } from './files-tag';
import type { FileHit, FileItem } from '@repo/contracts/universal';

interface FilesResultFactsProps {
  file: FileItem
  hit: FileHit
  onSearch: (query: string) => void
}

export function FilesResultFacts({ file, hit, onSearch }: FilesResultFactsProps) {
  return (
    <dl className="flex flex-col border-y py-1.5">
      <FilesResultFact label={m.files_found()}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {filesSearchWhere({ file, hit })}
          <FilesCloseness closeness={hit.closeness} />
        </span>
      </FilesResultFact>
      <FilesResultFact label={m.files_added()}>
        {filesDay(file.created_at)}
        {' '}
        <span className="text-muted-foreground">{filesSearchSource(file)}</span>
      </FilesResultFact>
      {file.tags.length > 0 ? (
        <FilesResultFact label={m.files_tags()}>
          <span className="flex flex-wrap gap-1">
            {file.tags.map((tag) => (
              <FilesTag
                key={tag}
                tag={tag}
                onSearch={onSearch}
              />
            ))}
          </span>
        </FilesResultFact>
      ) : null}
    </dl>
  );
}
