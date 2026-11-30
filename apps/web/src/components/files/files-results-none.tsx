import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { EmptyCompact } from '@repo/ui/empty';
import { Link } from '@tanstack/react-router';
import { match, P } from 'ts-pattern';
import { filesSearchFilters } from '@/services/files-search/files-search.utils';
import IconSearch from '~icons/lucide/search-x';
import type { FileResultsSearch } from '@repo/contracts/universal';

interface FilesResultsNoneProps {
  params: FileResultsSearch
  onChange: (change: FileResultsSearch) => void
}

export function FilesResultsNone({ params, onChange }: FilesResultsNoneProps) {
  const { q } = params;
  const unquoted = q?.replaceAll(/["“”„«»]/gu, '').trim();

  const clear = () => onChange({
    tag: undefined,
    kind: undefined,
    added_after: undefined,
    added_before: undefined,
    status: undefined,
  });

  return (
    <EmptyCompact
      className="min-h-80"
      description={q === undefined ? undefined : match(unquoted === q).with(true, () => m.files_none_close()).otherwise(() => m.files_none_exact())}
      icon={<IconSearch />}
      title={q === undefined ? m.files_none_filtered() : m.files_none_title({ query: unquoted ?? q })}
    >
      {match({
        hasFilters: filesSearchFilters(params).length > 0,
        isQuoted: unquoted !== q,
        unquoted,
      })
        .with({ hasFilters: true }, () => (
          <Button
            size="sm"
            variant="outline"
            onClick={clear}
          >{m.files_filter_clear()}</Button>
        ))
        .with({ isQuoted: true, unquoted: P.string.minLength(1) }, ({ unquoted: words }) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onChange({ q: words })}
          >{m.files_search_unquoted()}</Button>
        ))
        .otherwise(() => (
          <Button
            render={<Link to="/library" />}
            size="sm"
            variant="outline"
          >{m.files_trash_back()}</Button>
        ))}
    </EmptyCompact>
  );
}
