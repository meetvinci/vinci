import { m } from '@repo/i18n/client';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@repo/ui/command';
import { Skeleton } from '@repo/ui/skeleton';
import { useState } from 'react';
import { useFilesLibrary } from '@/hooks/use-files-library';
import { dataModelProblem } from '@/services/data-model/data-model.utils';
import { FILES } from '@/services/files/files.constants';
import { FilesIcon } from './files-icon';

interface FilesPickerProps {
  linkedIds: string[]
  onPick: (fileId: string) => void
}

export function FilesPicker({ linkedIds, onPick }: FilesPickerProps) {
  const [query, setQuery] = useState('');
  const library = useFilesLibrary({ isTrashed: false });
  const typed = query.trim().toLowerCase();
  const found = library.files.filter((file) => !linkedIds.includes(file.id) && file.name.toLowerCase().includes(typed));
  const shown = found.slice(0, FILES.linkableMax);

  return (
    <Command value={query} onValueChange={setQuery}>
      <CommandInput placeholder={m.files_entry_search()} />
      <CommandList>
        {library.isPending ? (
          <div className="flex flex-col gap-2 p-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-28" />
          </div>
        ) : null}
        {library.error ? <p className="px-3 py-3 text-sm text-foreground" role="alert">{dataModelProblem({ error: library.error, failed: m.files_load_failed() })}</p> : null}
        {library.isComplete && shown.length === 0 ? <CommandEmpty>{m.files_link_none()}</CommandEmpty> : null}
        <CommandGroup>
          {shown.map((file) => (
            <CommandItem
              key={file.id}
              value={file.id}
              onClick={() => onPick(file.id)}
            >
              <FilesIcon className="size-3.5" kind={file.kind} />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      {found.length > shown.length ? <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">{m.data_model_relation_narrow()}</p> : null}
    </Command>
  );
}
