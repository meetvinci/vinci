import { cn } from '@repo/ui/cn';
import type { ReactNode } from 'react';

interface DataModelSplitProps {
  view: 'sheet' | 'panel' | 'page'
  sheet: ReactNode
  children: ReactNode
}

export function DataModelSplit({ view, sheet, children }: DataModelSplitProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', view === 'page' && 'hidden', view === 'panel' && 'max-lg:hidden')}>
        {sheet}
      </div>
      {children}
    </div>
  );
}
