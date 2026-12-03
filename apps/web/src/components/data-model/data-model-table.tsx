import { cn } from '@repo/ui/cn';
import { DataModelSheet } from './data-model-sheet';
import type { DataSheetSearch } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelTableProps {
  tableKey: string
  openKey: string | undefined
  view: 'sheet' | 'panel' | 'page'
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
  children: ReactNode
}

export function DataModelTable({ tableKey, openKey, view, search, onSearch, children }: DataModelTableProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', view === 'page' && 'hidden', view === 'panel' && 'max-lg:hidden')}>
        <DataModelSheet
          openKey={openKey}
          search={search}
          tableKey={tableKey}
          onSearch={onSearch}
        />
      </div>
      {children}
    </div>
  );
}
