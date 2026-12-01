import { DataModelSheet } from './data-model-sheet';
import type { DataSheetSearch } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelTableProps {
  tableKey: string
  search: DataSheetSearch
  onSearch: (search: DataSheetSearch) => void
  children: ReactNode
}

export function DataModelTable({ tableKey, search, onSearch, children }: DataModelTableProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <DataModelSheet
          search={search}
          tableKey={tableKey}
          onSearch={onSearch}
        />
      </div>
      {children}
    </div>
  );
}
