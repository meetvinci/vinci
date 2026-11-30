import { cn } from '@repo/ui/cn';
import { FILES } from '@/services/files/files.constants';
import type { FilesScaleStyle } from '@/types/files.types';
import type { ReactNode } from 'react';

interface FilesPreviewFrameProps {
  className?: string
  children: ReactNode
}

export function FilesPreviewFrame({ className, children }: FilesPreviewFrameProps) {
  const style: FilesScaleStyle = FILES.scale;

  return (
    <div className="@container size-full">
      <div className={cn('relative size-full overflow-hidden', className)} style={style}>{children}</div>
    </div>
  );
}
