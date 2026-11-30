import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useDataModelRecordOpen } from '@/hooks/use-data-model-record-open';
import { dataModelSheetQuery } from '@/services/data-model/data-model.client';
import IconChevronDown from '~icons/lucide/chevron-down';
import IconChevronUp from '~icons/lucide/chevron-up';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataSheetSearch } from '@repo/contracts/universal';

interface DataModelRecordStepsProps {
  tableKey: string
  entryId: number
  search: DataSheetSearch
  view: DataModelTypes.DataModelRecordView
}

export function DataModelRecordSteps({ tableKey, entryId, search, view }: DataModelRecordStepsProps) {
  const entries = useInfiniteQuery(dataModelSheetQuery({ tableKey, search }));
  const open = useDataModelRecordOpen();
  const ids = [...new Set(entries.data?.pages.flatMap((page) => page.data.map((entry) => entry.id)))];
  const index = ids.indexOf(entryId);

  if (index === -1) {
    return null;
  }

  const previous = index > 0 ? ids.at(index - 1) : undefined;
  const next = ids.at(index + 1);
  const position = { position: index + 1, count: ids.length };

  const step = (id: number) => open({
    view,
    tableKey,
    entryId: id,
    replace: true,
  });

  const forward = async () => {
    if (next !== undefined) {
      await step(next);
      return;
    }

    const more = await entries.fetchNextPage();
    const following = more.data?.pages.at(-1)?.data.find((entry) => !ids.includes(entry.id));

    if (following) {
      await step(following.id);
    }
  };

  return (
    <>
      <span className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums">
        {entries.hasNextPage ? m.data_model_record_position_more(position) : m.data_model_record_position(position)}
      </span>
      <Button
        aria-label={m.data_model_record_previous()}
        disabled={previous === undefined}
        size="icon-xs"
        title={m.data_model_record_previous()}
        variant="quiet"
        onClick={() => previous !== undefined && void step(previous)}
      >
        <IconChevronUp />
      </Button>
      <Button
        aria-label={m.data_model_record_next()}
        disabled={(next === undefined && !entries.hasNextPage) || entries.isFetchingNextPage}
        size="icon-xs"
        title={m.data_model_record_next()}
        variant="quiet"
        onClick={() => void forward()}
      >
        <IconChevronDown />
      </Button>
    </>
  );
}
