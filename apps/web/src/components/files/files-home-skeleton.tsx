import { Skeleton } from '@repo/ui/skeleton';
import { FILES } from '@/services/files/files.constants';

export function FilesHomeSkeleton() {
  return (
    <div aria-busy="true">
      <div className="flex h-10 items-center"><Skeleton className="h-4 w-24" /></div>
      <div className="items-end gap-x-7 gap-y-6 pt-2 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-4 sm:flex sm:flex-wrap">
        {Array.from({ length: FILES.skeletons }, (_, index) => (
          <div className="flex min-w-0 flex-col gap-2 sm:w-(--files-cover)" key={index}>
            <Skeleton className="aspect-3/4 w-full" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-5 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
