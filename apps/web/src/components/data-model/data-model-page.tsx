import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { LayoutPageHeader } from '@/components/layout/layout-page-header';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import type { ReactNode } from 'react';

interface DataModelPageProps {
  children: ReactNode
}

export function DataModelPage({ children }: DataModelPageProps) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (queryClient.isMutating({ mutationKey: DATA_MODEL.queryKey }) > 0) {
        event.preventDefault();
      }
    };

    window.addEventListener('beforeunload', guard);

    return () => window.removeEventListener('beforeunload', guard);
  }, [queryClient]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <LayoutPageHeader />
      {children}
    </div>
  );
}
