import { FILE_NAME } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { Input } from '@repo/ui/input';
import { useDataModelTextDraft } from '@/hooks/use-data-model-text-draft';
import { useFilesEdit } from '@/hooks/use-files-edit';
import type { FileItem } from '@repo/contracts/universal';

interface FilesNameProps {
  file: FileItem
}

export function FilesName({ file }: FilesNameProps) {
  const { rename } = useFilesEdit();

  const draft = useDataModelTextDraft({
    initial: file.name,
    onCommit: (text) => {
      const name = text.trim();

      if (!FILE_NAME.test(name)) {
        return false;
      }

      rename({ fileId: file.id, name });

      return true;
    },
  });

  return (
    <Input
      aria-label={m.files_name()}
      maxLength={255}
      title={file.name}
      value={draft.text}
      variant="name"
      onBlur={draft.finish}
      onChange={(event) => draft.change(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }

        if (event.key === 'Escape') {
          event.stopPropagation();
          draft.cancel();
          event.currentTarget.blur();
        }
      }}
    />
  );
}
