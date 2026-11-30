import { m } from '@repo/i18n/client';
import { useState } from 'react';
import { useFilesUpload } from '@/hooks/use-files-upload';
import IconUpload from '~icons/lucide/upload';
import type { DragEvent, ReactNode } from 'react';

interface FilesDropZoneProps {
  children: ReactNode
}

export function FilesDropZone({ children }: FilesDropZoneProps) {
  const [depth, setDepth] = useState(0);
  const { upload } = useFilesUpload();
  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');

  return (
    <div
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
      role="presentation"
      onDragEnter={(event) => {
        if (hasFiles(event)) {
          setDepth((current) => current + 1);
        }
      }}
      onDragLeave={(event) => {
        if (hasFiles(event)) {
          setDepth((current) => Math.max(0, current - 1));
        }
      }}
      onDragOver={(event) => {
        if (hasFiles(event)) {
          event.preventDefault();
        }
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) {
          return;
        }

        event.preventDefault();
        setDepth(0);
        upload([...event.dataTransfer.files]);
      }}
    >
      {children}
      {depth > 0 ? (
        <div className="pointer-events-none absolute inset-3 z-50 grid place-items-center rounded-2xl border-2 border-dashed border-ring bg-background/90">
          <p className="flex items-center gap-2 text-base font-medium text-foreground">
            <IconUpload aria-hidden="true" />
            {m.files_drop()}
          </p>
        </div>
      ) : null}
    </div>
  );
}
