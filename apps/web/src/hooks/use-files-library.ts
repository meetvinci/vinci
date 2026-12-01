import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { filesListQuery } from '@/services/files/files.client';
import type * as FilesTypes from '@/types/files.types';

export function useFilesLibrary({ isTrashed, isEnabled = true }: FilesTypes.FilesListParams) {
  const list = useInfiniteQuery({ ...filesListQuery({ isTrashed }), enabled: isEnabled });
  const { hasNextPage, isFetching, isError, fetchNextPage } = list;

  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetching, isError, fetchNextPage]);

  return {
    files: list.data?.pages.flatMap((page) => page.data) ?? [],
    isPending: list.isPending,
    isComplete: list.isSuccess && !hasNextPage,
    error: list.error,
    refetch: list.refetch,
  };
}
