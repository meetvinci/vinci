import { Skeleton } from '@repo/ui/skeleton';
import { match } from 'ts-pattern';
import type { FileLayout } from '@repo/contracts/universal';

interface FilesResultsSkeletonProps {
  layout: FileLayout
}

export function FilesResultsSkeleton({ layout }: FilesResultsSkeletonProps) {
  return match(layout)
    .with('list', () => (
      <div aria-busy="true">
        {[0, 1, 2].map((row) => (
          <div className="grid grid-cols-[minmax(0,6fr)_minmax(0,5fr)] gap-x-10 gap-y-5 pb-14 max-lg:grid-cols-1" key={row}>
            <Skeleton className="aspect-[1.45] max-h-105 w-full" />
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <Skeleton className="size-9" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="h-4 w-2/5" />
                </div>
              </div>
              <div className="flex flex-col gap-4 border-y py-4">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-4 w-3/5" />
              </div>
            </div>
          </div>
        ))}
      </div>
    ))
    .with('wall', () => (
      <div aria-busy="true" className="grid grid-cols-3 gap-x-5 gap-y-7 max-lg:grid-cols-2 max-sm:grid-cols-1">
        {Array.from({ length: 6 }, (_, tile) => (
          <div className="flex flex-col gap-2" key={tile}>
            <Skeleton className="aspect-[1.45] w-full" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
    ))
    .exhaustive();
}
