import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { Skeleton } from '@repo/ui/skeleton';
import { toasty } from '@repo/ui/sonner';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { match, P } from 'ts-pattern';
import { DataModelProblem } from '@/components/data-model/data-model-problem';
import { dataModelProblem } from '@/services/data-model/data-model.utils';
import { filesEntryQuery, filesLink, filesUnlink } from '@/services/files/files.client';
import { FILES } from '@/services/files/files.constants';
import IconFiles from '~icons/lucide/files';
import IconLink from '~icons/lucide/link';
import IconUnlink from '~icons/lucide/unlink';
import { FilesIcon } from './files-icon';
import { FilesPicker } from './files-picker';

interface FilesEntryProps {
  entryId: number
  isReadOnly: boolean
}

export function FilesEntry({ entryId, isReadOnly }: FilesEntryProps) {
  const [isPicking, setIsPicking] = useState(false);
  const linked = useQuery(filesEntryQuery({ entryId }));
  const files = linked.data?.files ?? [];
  const meta = { invalidates: [[...FILES.queryKey]] };

  const link = useMutation({
    mutationKey: FILES.editKey,
    mutationFn: filesLink,
    meta,
    onError: (error) => toasty(dataModelProblem({ error, failed: m.files_link_failed() }), '⚠️'),
  });

  const unlink = useMutation({
    mutationKey: FILES.editKey,
    mutationFn: filesUnlink,
    meta,
    onError: (error) => toasty(dataModelProblem({ error, failed: m.files_unlink_failed() }), '⚠️'),
  });

  return (
    <section className="flex min-w-0 flex-col">
      <div className="flex h-8 min-w-0 items-center gap-1.5">
        <IconFiles aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
        <h3 className="truncate text-sm font-semibold text-foreground">{m.files_title()}</h3>
        {linked.data ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{files.length}</span> : null}
        <span className="flex-1" />
        {isReadOnly ? null : (
          <Popover open={isPicking} onOpenChange={setIsPicking}>
            <PopoverTrigger render={<Button size="xs" variant="quiet" />}>
              <IconLink />
              {m.files_entry_link()}
            </PopoverTrigger>
            <PopoverContent
              align="end"
              arrow={false}
              className="w-72 p-0"
              sideOffset={2}
            >
              <FilesPicker
                linkedIds={files.map((file) => file.id)}
                onPick={(fileId) => {
                  link.mutate({ fileId, entryId });
                  setIsPicking(false);
                }}
              />
            </PopoverContent>
          </Popover>
        )}
      </div>
      {match(linked)
        .with({ data: P.nonNullable }, ({ data }) => (data.files.length === 0 ? (
          <p className="flex h-8 items-center px-2 text-xs text-muted-foreground">{m.files_entry_none()}</p>
        ) : (
          <ul className="flex min-w-0 flex-col">
            {data.files.map((file) => (
              <li className="flex h-8 min-w-0 items-center gap-1 rounded-md pr-1 hover:bg-muted" key={file.id}>
                <Link
                  className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  params={{ fileId: file.id }}
                  title={m.files_open({ name: file.name })}
                  to="/library/$fileId"
                >
                  <FilesIcon className="size-3.5" kind={file.kind} />
                  <span className="truncate">{file.name}</span>
                </Link>
                {isReadOnly ? null : (
                  <Button
                    aria-label={m.files_unlink({ name: file.name })}
                    className="shrink-0"
                    size="icon-xs"
                    title={m.files_unlink({ name: file.name })}
                    variant="quiet"
                    onClick={() => unlink.mutate({ fileId: file.id, entryId })}
                  ><IconUnlink /></Button>
                )}
              </li>
            ))}
          </ul>
        )))
        .with({ error: P.nonNullable }, ({ error, refetch }) => (
          <DataModelProblem
            error={error}
            failed={m.files_entry_failed()}
            variant="inline"
          >
            <Button
              size="xs"
              variant="outline"
              onClick={() => void refetch()}
            >{m.data_model_retry()}</Button>
          </DataModelProblem>
        ))
        .otherwise(() => <div aria-busy="true" className="flex h-8 items-center px-2"><Skeleton className="h-3.5 w-40" /></div>)}
    </section>
  );
}
