import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useNavigate } from '@tanstack/react-router';
import { useFilesEdit } from '@/hooks/use-files-edit';
import { useFilesTrash } from '@/hooks/use-files-trash';
import { FILES } from '@/services/files/files.constants';
import IconDownload from '~icons/lucide/download';
import IconTag from '~icons/lucide/tag';
import IconTrash from '~icons/lucide/trash-2';
import IconX from '~icons/lucide/x';
import IconSpinner from '~icons/svg-spinners/90-ring-with-bg';
import { FilesTagPicker } from './files-tag-picker';
import type { FileItem } from '@repo/contracts/universal';

interface FilesSelectionBarProps {
  files: FileItem[]
  onClear: () => void
}

export function FilesSelectionBar({ files, onClear }: FilesSelectionBarProps) {
  const navigate = useNavigate();
  const { download, isDownloading } = useFilesEdit();
  const { trash } = useFilesTrash();
  const isTooMany = files.length > FILES.bulkMax;

  const remove = () => {
    if (files.some((file) => file.entries.length > 0)) {
      void navigate({ to: '/library/move-to-trash', search: (previous) => ({ ...previous, files: files.map((file) => file.id) }) });
      return;
    }

    trash.mutate(files);
  };

  return (
    <div
      aria-label={m.files_selection()}
      className="absolute inset-x-0 bottom-16 z-30 mx-auto flex w-fit max-w-[calc(100%-1rem)] flex-wrap items-center gap-1.5 rounded-xl border bg-popover p-2 text-popover-foreground shadow-lg"
      role="toolbar"
    >
      <span aria-live="polite" className="px-2 text-sm font-medium tabular-nums">{m.files_selected({ count: files.length })}</span>
      {isTooMany ? <span className="px-1 text-xs text-muted-foreground">{m.files_selected_max({ count: FILES.bulkMax })}</span> : (
        <>
          <FilesTagPicker
            files={files}
            side="top"
            variant="outline"
          >
            <IconTag />
            <span className="max-sm:sr-only">{m.files_tag()}</span>
          </FilesTagPicker>
          <Button
            disabled={isDownloading || files.length > FILES.downloadMax}
            size="xs"
            title={files.length > FILES.downloadMax ? m.files_download_max({ count: FILES.downloadMax }) : undefined}
            variant="outline"
            onClick={() => download({ files })}
          >
            {isDownloading ? <IconSpinner /> : <IconDownload />}
            <span className="max-sm:sr-only">{m.files_download()}</span>
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={remove}
          >
            <IconTrash />
            <span className="max-sm:sr-only">{m.files_trash_move()}</span>
          </Button>
        </>
      )}
      <Button
        aria-label={m.files_selection_clear()}
        size="icon-xs"
        title={m.files_selection_clear()}
        variant="quiet"
        onClick={onClear}
      ><IconX /></Button>
    </div>
  );
}
