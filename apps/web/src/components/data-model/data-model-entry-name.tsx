import { m } from '@repo/i18n/client';
import { Skeleton } from '@repo/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { dataModelEntryQuery } from '@/services/data-model/data-model.client';

interface DataModelEntryNameProps {
  entryId: number
}

export function DataModelEntryName({ entryId }: DataModelEntryNameProps) {
  const entry = useQuery(dataModelEntryQuery({ entryId }));

  if (entry.isPending) {
    return <Skeleton className="h-3 w-16" />;
  }

  return <span className="truncate">{entry.data?.name ?? m.data_model_entry_unknown()}</span>;
}
