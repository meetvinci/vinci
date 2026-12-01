import { fileKind } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/select';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { filesSummaryQuery } from '@/services/files/files.client';
import { filesLabelKinds } from '@/services/files/files.utils';
import IconFilter from '~icons/lucide/list-filter';
import type { FileResultsSearch } from '@repo/contracts/universal';

interface FilesResultsFilterProps {
  params: FileResultsSearch
  onChange: (change: FileResultsSearch) => void
}

export function FilesResultsFilter({ params, onChange }: FilesResultsFilterProps) {
  const id = useId();
  const summary = useQuery(filesSummaryQuery());
  const known = (summary.data?.tags ?? []).map(({ tag }) => tag);
  const tags = params.tag === undefined || known.includes(params.tag) ? known : [params.tag, ...known];

  return (
    <Popover>
      <PopoverTrigger
        render={(
          <Button
            aria-label={m.files_filter()}
            size="sm"
            title={m.files_filter()}
            variant="outline"
          />
        )}
      >
        <IconFilter />
        <span className="max-sm:hidden">{m.files_filter()}</span>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        arrow={false}
        className="w-72 p-3"
        sideOffset={4}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-kind`}>{m.files_group_kind()}</Label>
            <Select value={params.kind ?? ''} onValueChange={(kind) => onChange({ kind: fileKind.safeParse(kind).data })}>
              <SelectTrigger id={`${id}-kind`}><SelectValue>{params.kind ? filesLabelKinds(params.kind) : m.files_filter_any()}</SelectValue></SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value="">{m.files_filter_any()}</SelectItem>
                {fileKind.options.map((kind) => <SelectItem key={kind} value={kind}>{filesLabelKinds(kind)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-tag`}>{m.files_tag()}</Label>
            <Select value={params.tag ?? ''} onValueChange={(tag) => onChange({ tag: tag === '' ? undefined : tag })}>
              <SelectTrigger id={`${id}-tag`}><SelectValue>{params.tag ?? m.files_filter_any()}</SelectValue></SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value="">{m.files_filter_any()}</SelectItem>
                {tags.map((tag) => <SelectItem key={tag} value={tag}>{tag}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${id}-after`}>{m.files_filter_after()}</Label>
              <Input
                id={`${id}-after`}
                max={params.added_before}
                type="date"
                value={params.added_after ?? ''}
                onChange={(event) => onChange({ added_after: event.target.value || undefined })}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${id}-before`}>{m.files_filter_before()}</Label>
              <Input
                id={`${id}-before`}
                min={params.added_after}
                type="date"
                value={params.added_before ?? ''}
                onChange={(event) => onChange({ added_before: event.target.value || undefined })}
              />
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
