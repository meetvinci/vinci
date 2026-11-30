import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Checkbox } from '@repo/ui/checkbox';
import { EmptyCompact } from '@repo/ui/empty';
import { Skeleton } from '@repo/ui/skeleton';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { match, P } from 'ts-pattern';
import { DataModelProblem } from '@/components/data-model/data-model-problem';
import { useFilesLibrary } from '@/hooks/use-files-library';
import { useFilesTrash } from '@/hooks/use-files-trash';
import { FILES } from '@/services/files/files.constants';
import { filesDay, filesFacts, filesPageUrl } from '@/services/files/files.utils';
import IconRestore from '~icons/lucide/archive-restore';
import IconTrash from '~icons/lucide/trash-2';
import { FilesIcon } from './files-icon';
import type { FileItem } from '@repo/contracts/universal';

export function FilesTrash() {
  const library = useFilesLibrary({ isTrashed: true });
  const { restore } = useFilesTrash();
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = library.files.filter((file) => selected.includes(file.id));
  const isAll = library.files.length > 0 && chosen.length === library.files.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b px-5 py-1.5">
        {library.files.length > 0 ? (
          <Checkbox
            aria-label={m.files_select_all()}
            checked={isAll}
            indeterminate={chosen.length > 0 && !isAll}
            onCheckedChange={() => setSelected(isAll ? [] : library.files.slice(0, FILES.bulkMax).map((file) => file.id))}
          />
        ) : null}
        <p aria-live="polite" className="min-w-0 flex-1 text-sm text-muted-foreground">
          {chosen.length > 0 ? m.files_selected({ count: chosen.length }) : m.files_trash_description()}
        </p>
        {chosen.length > 0 ? (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => restore.mutate(chosen)}
            >
              <IconRestore />
              {m.files_restore()}
            </Button>
            <FilesTrashDelete files={chosen} />
          </>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {match(library)
          .with({ files: P.when((files) => files.length > 0) }, ({ files }) => (
            <ul className="flex flex-col">
              {files.map((file) => (
                <li className="flex min-h-12 items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/60" key={file.id}>
                  <Checkbox
                    aria-label={m.files_select({ name: file.name })}
                    checked={selected.includes(file.id)}
                    onCheckedChange={() => setSelected(selected.includes(file.id) ? selected.filter((id) => id !== file.id) : [...selected, file.id])}
                  />
                  <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xs bg-muted">
                    {file.cover ? (
                      <img
                        alt=""
                        className="size-full object-cover object-top"
                        loading="lazy"
                        src={filesPageUrl({ fileId: file.id, page: file.cover.page })}
                      />
                    ) : <FilesIcon kind={file.kind} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm text-foreground">{file.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{filesFacts(file)}{file.trashed_at ? ` · ${m.files_trashed_on({ day: filesDay(file.trashed_at) })}` : ''}</span>
                  </span>
                  <Button
                    aria-label={m.files_restore_name({ name: file.name })}
                    size="xs"
                    variant="outline"
                    onClick={() => restore.mutate([file])}
                  >
                    <IconRestore />
                    <span className="max-sm:hidden">{m.files_restore()}</span>
                  </Button>
                  <FilesTrashDelete files={[file]} size="xs" />
                </li>
              ))}
            </ul>
          ))
          .with({ error: P.nonNullable }, ({ error, refetch }) => (
            <DataModelProblem
              error={error}
              failed={m.files_load_failed()}
              onRetry={() => void refetch()}
            />
          ))
          .with({ isComplete: true }, () => (
            <EmptyCompact
              className="h-full"
              icon={<IconTrash />}
              title={m.files_trash_empty()}
            >
              <Button
                render={<Link to="/library" />}
                size="sm"
                variant="outline"
              >{m.files_trash_back()}</Button>
            </EmptyCompact>
          ))
          .otherwise(() => (
            <div aria-busy="true" className="flex flex-col gap-4 p-2">
              {Array.from({ length: FILES.skeletons }, (_, index) => <Skeleton className="h-8 w-full max-w-xl" key={index} />)}
            </div>
          ))}
      </div>
    </div>
  );
}

interface FilesTrashDeleteProps {
  files: FileItem[]
  size?: 'xs' | 'sm'
}

function FilesTrashDelete({ files, size = 'sm' }: FilesTrashDeleteProps) {
  return (
    <Button
      aria-label={size === 'xs' ? m.files_delete_name({ name: files[0]?.name ?? '' }) : undefined}
      render={<Link search={{ files: files.map((file) => file.id) }} to="/library/trash/delete" />}
      size={size}
      variant="outline"
    >
      <IconTrash />
      <span className={size === 'xs' ? 'max-sm:hidden' : undefined}>{m.files_delete()}</span>
    </Button>
  );
}
