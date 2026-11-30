import { Skeleton } from '@repo/ui/skeleton';
import { useEffect, useRef } from 'react';

interface DataModelSheetMoreProps {
  hasMore: boolean
  isLoading: boolean
  onLoadMore: () => void
}

export function DataModelSheetMore({ hasMore, isLoading, onLoadMore }: DataModelSheetMoreProps) {
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = sentinel.current;

    if (!node || !hasMore || isLoading) {
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onLoadMore();
      }
    }, { rootMargin: '400px 0px' });

    observer.observe(node);

    return () => observer.disconnect();
  }, [hasMore, isLoading, onLoadMore]);

  if (!hasMore) {
    return null;
  }

  return (
    <div className="sticky left-0 flex w-64 flex-col gap-2 p-3" ref={sentinel}>
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-4 w-32" />
    </div>
  );
}
