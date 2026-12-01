import { m } from '@repo/i18n/client';
import { Link } from '@tanstack/react-router';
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
  const source = hit.value_source;

  return (
    <dl className="flex flex-col border-y py-1.5">
      <FilesResultFact label={m.files_found()}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {filesSearchWhere({ file, hit })}
          <FilesCloseness closeness={hit.closeness} />
        </span>
      </FilesResultFact>
      {source ? (
        <FilesResultFact label={m.files_filled_in()}>
          {m.files_value({ field: source.field_label, value: source.value_label })}
          {' '}
          <Link
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            params={{ tableKey: source.table_key, entryId: String(source.entry_id) }}
            to="/data-model/$tableKey/entries/$entryId"
          >{m.files_filled_on({ entry: source.entry_name })}</Link>
        </FilesResultFact>
      ) : null}
      {file.entries.length > 0 ? (
        <FilesResultFact label={m.files_used_in()}>
          <span className="flex flex-col gap-1">
            {file.entries.map((entry) => (
              <span key={entry.entry_id}>
                {entry.name}
                {' '}
                <span className="text-muted-foreground">{entry.table_label}</span>
              </span>
            ))}
          </span>
        </FilesResultFact>
      ) : null}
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
