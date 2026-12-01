import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { filesPassagesQuery } from '@/services/files/files.client';
import type * as FilesTypes from '@/types/files.types';

export function useFilesPassage({ file, passageId, isWhole }: FilesTypes.FilesPassageParams) {
  const list = useInfiniteQuery({
    ...filesPassagesQuery(file),
    select: ({ pages }) => {
      const passages = pages.flatMap((page) => page.data);
      const passage = passages.find((candidate) => candidate.id === passageId);

      const isMissing = passageId !== undefined && passage === undefined;

      return {
        passages,
        passage,
        isMissing,
        isShort: isWhole || isMissing,
      };
    },
  });

  const { data, hasNextPage, isFetching, isError, fetchNextPage } = list;
  const isMissing = data?.isMissing ?? false;
  const isShort = data?.isShort ?? false;

  useEffect(() => {
    if (isShort && hasNextPage && !isFetching && !isError) {
      void fetchNextPage();
    }
  }, [isShort, hasNextPage, isFetching, isError, fetchNextPage]);

  return {
    passages: data?.passages ?? [],
    passage: data?.passage,
    isLooking: list.isPending || (isMissing && hasNextPage && !isError),
    list,
  };
}
