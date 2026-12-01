import { m } from '@repo/i18n/client';
import { Link } from '@tanstack/react-router';
import IconCheck from '~icons/lucide/check';
import type { FileValueSource } from '@repo/contracts/universal';

interface FilesReaderSourceProps {
  source: FileValueSource
}

export function FilesReaderSource({ source }: FilesReaderSourceProps) {
  return (
    <Link
      className="flex max-w-full min-w-0 items-center gap-1 rounded-md bg-zinc-800 px-1.5 py-0.5 text-xs text-white shadow-sm outline-none hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-ring"
      params={{ tableKey: source.table_key, entryId: String(source.entry_id) }}
      title={m.files_value_on({ entry: source.entry_name, quote: source.quote })}
      to="/data-model/$tableKey/entries/$entryId"
    >
      <IconCheck aria-hidden="true" className="size-3 shrink-0" />
      <span className="truncate">{m.files_value({ field: source.field_label, value: source.value_label })}</span>
    </Link>
  );
}
