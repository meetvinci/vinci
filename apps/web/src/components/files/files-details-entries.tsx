import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { toasty } from '@repo/ui/sonner';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { DataModelIconTable } from '@/components/data-model/data-model-icon';
import { dataModelProblem } from '@/services/data-model/data-model.utils';
import { filesLink, filesUnlink } from '@/services/files/files.client';
import { FILES } from '@/services/files/files.constants';
import IconPlus from '~icons/lucide/plus';
import IconUnlink from '~icons/lucide/unlink';
import { FilesDetailsSection } from './files-details-section';
import { FilesEntryPicker } from './files-entry-picker';
import type { FileDetail } from '@repo/contracts/universal';

interface FilesDetailsEntriesProps {
  file: FileDetail
}

export function FilesDetailsEntries({ file }: FilesDetailsEntriesProps) {
  const [isPicking, setIsPicking] = useState(false);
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
    <FilesDetailsSection
      action={(
        <Popover open={isPicking} onOpenChange={setIsPicking}>
          <PopoverTrigger render={<Button size="xs" variant="quiet" />}>
            <IconPlus />
            {m.files_link_entry()}
          </PopoverTrigger>
          <PopoverContent
            align="end"
            arrow={false}
            className="w-72 p-0"
            sideOffset={2}
          >
            <FilesEntryPicker
              linkedIds={file.entries.map((entry) => entry.entry_id)}
              onPick={(entryId) => {
                link.mutate({ fileId: file.id, entryId });
                setIsPicking(false);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
      title={m.files_used_in()}
    >
      {file.entries.length === 0 ? <p className="text-muted-foreground">{m.files_used_in_none()}</p> : (
        <ul className="flex flex-col">
          {file.entries.map((entry) => (
            <li className="-mx-2 flex min-w-0 items-center gap-1 rounded-md pr-1 hover:bg-muted" key={entry.entry_id}>
              <Link
                className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                params={{ tableKey: entry.table_key, entryId: String(entry.entry_id) }}
                to="/data-model/$tableKey/entries/$entryId"
              >
                <span className="shrink-0 text-muted-foreground"><DataModelIconTable className="size-3.5" icon={entry.icon} /></span>
                <span className="truncate">{entry.name}</span>
                <span className="shrink-0 text-muted-foreground">{entry.table_label}</span>
              </Link>
              <Button
                aria-label={m.files_unlink({ name: entry.name })}
                className="shrink-0"
                size="icon-xs"
                title={m.files_unlink({ name: entry.name })}
                variant="quiet"
                onClick={() => unlink.mutate({ fileId: file.id, entryId: entry.entry_id })}
              ><IconUnlink /></Button>
            </li>
          ))}
        </ul>
      )}
    </FilesDetailsSection>
  );
}
