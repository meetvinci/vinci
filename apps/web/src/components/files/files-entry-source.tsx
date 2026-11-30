import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui/tooltip';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { filesEntryQuery } from '@/services/files/files.client';
import IconQuote from '~icons/lucide/quote';
import type { DataEntry, DataField } from '@repo/contracts/universal';

interface FilesEntrySourceProps {
  entry: DataEntry
  field: DataField
}

export function FilesEntrySource({ entry, field }: FilesEntrySourceProps) {
  const linked = useQuery(filesEntryQuery({ entryId: entry.id }));
  const value = field.kind === 'relation' ? entry.related[field.field_key] : entry.values[field.field_key];

  const source = linked.data?.value_sources.find((candidate) => candidate.field_key === field.field_key
    && JSON.stringify(candidate.value) === JSON.stringify(value));

  if (!source) {
    return null;
  }

  const label = m.files_value_source_open({ field: field.label });

  return (
    <Tooltip>
      <TooltipTrigger
        render={(
          <Button
            aria-label={label}
            className="shrink-0"
            render={(
              <Link
                params={{ fileId: source.file_id }}
                search={{ passage: source.passage_id ?? undefined }}
                to="/library/$fileId"
              />
            )}
            size="icon-xs"
            variant="quiet"
          />
        )}
      >
        <IconQuote />
      </TooltipTrigger>
      <TooltipContent className="max-w-72">
        {m.files_value_source({ file: linked.data?.files.find((file) => file.id === source.file_id)?.name ?? m.files_title(), quote: source.quote })}
      </TooltipContent>
    </Tooltip>
  );
}
