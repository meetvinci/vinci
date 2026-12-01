import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { LayoutPageHeader } from '@/components/layout/layout-page-header';
import { FILES } from '@/services/files/files.constants';
import { FilesDropZone } from './files-drop-zone';
import { FilesUploadTray } from './files-upload-tray';
import type { ReactNode } from 'react';

interface FilesPageProps {
  children: ReactNode
}

export function FilesPage({ children }: FilesPageProps) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (queryClient.isMutating({ mutationKey: FILES.queryKey }) > 0) {
        event.preventDefault();
      }
    };

    window.addEventListener('beforeunload', guard);

    return () => window.removeEventListener('beforeunload', guard);
  }, [queryClient]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <LayoutPageHeader />
      <FilesDropZone>
        {children}
        <FilesUploadTray />
      </FilesDropZone>
    </div>
  );
}
