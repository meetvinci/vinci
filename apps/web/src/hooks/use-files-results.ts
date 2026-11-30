import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useFilesLibrary } from '@/hooks/use-files-library';
import { filesSearchFilters, filesSearchIsMatch } from '@/services/files-search/files-search.utils';
import { filesSearchQuery } from '@/services/files/files.client';
import type * as FilesTypes from '@/types/files.types';
import type { FileResultsSearch } from '@repo/contracts/universal';

export function useFilesResults(params: FileResultsSearch) {
  const isSearch = params.q !== undefined;
  const isBrowse = !isSearch && filesSearchFilters(params).length > 0;

  const search = useQuery({
    ...filesSearchQuery(params),
    enabled: isSearch,
    placeholderData: keepPreviousData,
  });

  const library = useFilesLibrary({ isTrashed: false, isEnabled: isBrowse });

  if (isSearch) {
    const { data, error, isPlaceholderData, refetch } = search;

    return {
      results: data?.files ?? [],
      coverage: data,
      isIdle: false,
      isDimmed: isPlaceholderData,
      isPending: data === undefined && error === null,
      error: data === undefined ? error : null,
      refetch,
    };
  }

  const results = library.files
    .filter((file) => isBrowse && filesSearchIsMatch({ file, params }))
    .map((file): FilesTypes.FilesResult => ({ file, name_match: false, hits: [] }));

  return {
    results,
    coverage: undefined,
    isIdle: !isBrowse,
    isDimmed: false,
    isPending: isBrowse && results.length === 0 && !library.isComplete && library.error === null,
    error: results.length === 0 ? library.error : null,
    refetch: library.refetch,
  };
}
