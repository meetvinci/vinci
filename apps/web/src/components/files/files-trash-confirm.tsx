import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { useFilesLibrary } from '@/hooks/use-files-library';
import { useFilesTrash } from '@/hooks/use-files-trash';

interface FilesTrashConfirmProps {
  fileIds: string[]
  onOpenChange: (isOpen: boolean) => void
  onTrashed: () => void
}

export function FilesTrashConfirm({ fileIds, onOpenChange, onTrashed }: FilesTrashConfirmProps) {
  const library = useFilesLibrary({ isTrashed: false });
  const { trash } = useFilesTrash();
  const files = library.files.filter((file) => fileIds.includes(file.id));
  const uses = files.flatMap((file) => file.entries.map((entry) => ({ file, entry })));

  return (
    <ConfirmationDialog
      canConfirm={files.length > 0}
      confirmLabel={m.files_trash_move()}
      details={uses.length > 0 ? (
        <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto rounded-md border px-3 py-2 text-left text-sm text-foreground">
          {uses.map(({ file, entry }) => (
            <li className="flex min-w-0 items-baseline justify-between gap-3" key={`${file.id}:${String(entry.entry_id)}`}>
              <span className="truncate">{entry.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{entry.table_label}</span>
            </li>
          ))}
        </ul>
      ) : null}
      pending={false}
      size="md"
      title={m.files_trash_title({ count: fileIds.length, name: files[0]?.name ?? '' })}
      variant="destructive"
      onConfirm={() => {
        trash.mutate(files);
        onTrashed();
      }}
      onOpenChange={onOpenChange}
    >
      {m.files_trash_used({ count: fileIds.length })}
    </ConfirmationDialog>
  );
}
