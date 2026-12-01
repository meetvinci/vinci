import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useFilesSeen } from '@/hooks/use-files-seen';
import { filesPassagesQuery } from '@/services/files/files.client';
import type { FileItem } from '@repo/contracts/universal';

export function useFilesSurroundings<T extends Element>(file: FileItem) {
  const { kind } = file;
  const { ref, isSeen } = useFilesSeen<T>();

  const list = useInfiniteQuery({
    ...filesPassagesQuery(file),
    enabled: isSeen && (kind === 'audio' || kind === 'email'),
    select: ({ pages }) => ({ passages: pages.flatMap((page) => page.data), isEnough: kind === 'email' }),
  });

  const { data, hasNextPage, isFetching, isError, fetchNextPage } = list;
  const isEnough = data?.isEnough ?? true;

  useEffect(() => {
    if (!isEnough && hasNextPage && !isFetching && !isError) {
      void fetchNextPage();
    }
  }, [isEnough, hasNextPage, isFetching, isError, fetchNextPage]);

  return { ref, passages: data?.passages };
}
