import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@repo/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useFilesEdit } from '@/hooks/use-files-edit';
import { filesSummaryQuery } from '@/services/files/files.client';
import { FILES } from '@/services/files/files.constants';
import IconCheck from '~icons/lucide/check';
import IconPlus from '~icons/lucide/plus';
import type { FileItem } from '@repo/contracts/universal';
import type { ComponentProps, ReactNode } from 'react';

interface FilesTagPickerProps {
  files: FileItem[]
  variant: ComponentProps<typeof Button>['variant']
  side?: 'top' | 'bottom'
  children: ReactNode
}

export function FilesTagPicker({ files, variant, side = 'bottom', children }: FilesTagPickerProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const summary = useQuery(filesSummaryQuery());
  const { tag } = useFilesEdit();
  const typed = query.trim().toLowerCase().slice(0, FILES.tagMax);
  const fileIds = files.map((file) => file.id);
  const common = (files[0]?.tags ?? []).filter((candidate) => files.every((file) => file.tags.includes(candidate)));
  const known = [...new Set([...common, ...(summary.data?.tags ?? []).map((item) => item.tag)])];
  const shown = known.filter((candidate) => candidate.includes(typed));
  const isFull = files.some((file) => file.tags.length >= FILES.tagsMax);

  const toggle = (candidate: string) => {
    const isOn = common.includes(candidate);

    tag({
      fileIds,
      add: isOn ? [] : [candidate],
      remove: isOn ? [candidate] : [],
    });
    setQuery('');
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger render={<Button size="xs" variant={variant} />}>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        arrow={false}
        className="w-56 p-0"
        side={side}
        sideOffset={4}
      >
        <Command value={query} onValueChange={setQuery}>
          <CommandInput maxLength={FILES.tagMax} placeholder={m.files_tag_placeholder()} />
          <CommandList>
            {shown.length === 0 && typed === '' ? <CommandEmpty>{m.files_tag_none()}</CommandEmpty> : null}
            <CommandGroup>
              {shown.map((candidate) => (
                <CommandItem
                  disabled={isFull && !common.includes(candidate) ? true : undefined}
                  key={candidate}
                  value={candidate}
                  onClick={() => toggle(candidate)}
                >
                  <span className="flex size-4 shrink-0 items-center justify-center">{common.includes(candidate) ? <IconCheck className="size-4 text-foreground" /> : null}</span>
                  <span className="min-w-0 flex-1 truncate">{candidate}</span>
                </CommandItem>
              ))}
              {typed !== '' && !known.includes(typed) && !isFull ? (
                <CommandItem value={`create-${typed}`} onClick={() => toggle(typed)}>
                  <IconPlus className="text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{m.files_tag_create({ tag: typed })}</span>
                </CommandItem>
              ) : null}
            </CommandGroup>
          </CommandList>
          {isFull ? <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">{m.files_tag_full({ count: FILES.tagsMax })}</p> : null}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
