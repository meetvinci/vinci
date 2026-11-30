import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { dataModelEntryQuery, dataModelTableQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelValueLinks } from '@/services/data-model/data-model.utils';
import IconLink from '~icons/lucide/link';
import IconPlus from '~icons/lucide/plus';
import IconUnlink from '~icons/lucide/unlink';
import { DataModelEntryName } from './data-model-entry-name';
import { DataModelFieldLink } from './data-model-field-link';
import { DataModelIconTable } from './data-model-icon';
import { DataModelRecordCreate } from './data-model-record-create';
import { DataModelRecordLink } from './data-model-record-link';
import { DataModelRelationPicker } from './data-model-relation-picker';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelRecordLinksProps {
  entry: DataEntry
  field: DataModelTypes.DataModelRelationField
  view: DataModelTypes.DataModelRecordView
  isReadOnly: boolean
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
  children?: ReactNode
}

export function DataModelRecordLinks({ entry, field, view, isReadOnly, onCommit, children }: DataModelRecordLinksProps) {
  const [isPicking, setIsPicking] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isAll, setIsAll] = useState(false);
  const target = useQuery(dataModelTableQuery({ tableKey: field.settings.target_table_key }));
  const ids = dataModelValueLinks(entry.related[field.field_key]);
  const shown = isAll ? ids : ids.slice(0, DATA_MODEL.linksMax);
  const icon = target.data?.icon ?? null;

  return (
    <section className="flex min-w-0 flex-col">
      <div className="flex h-8 min-w-0 items-center gap-1.5">
        <DataModelFieldLink
          className="flex min-w-0 items-center gap-1.5 rounded-sm outline-none hover:underline focus-visible:ring-1 focus-visible:ring-ring"
          fieldKey={field.field_key}
          tableKey={field.table_key}
          title={m.data_model_field_edit()}
        >
          <DataModelIconTable className="size-3.5 shrink-0 text-muted-foreground" icon={icon} />
          <h3 className="truncate text-sm font-semibold text-foreground">{field.label}</h3>
        </DataModelFieldLink>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{ids.length}</span>
        <span className="flex-1" />
        {isReadOnly ? null : (
          <>
            <Popover open={isPicking} onOpenChange={setIsPicking}>
              <PopoverTrigger render={<Button size="xs" variant="quiet" />}>
                <IconLink />
                {m.data_model_record_link_existing()}
              </PopoverTrigger>
              <PopoverContent
                align="end"
                arrow={false}
                className="w-72 p-0"
                sideOffset={2}
              >
                <DataModelRelationPicker
                  entry={entry}
                  field={field}
                  onCommit={onCommit}
                  onDone={() => setIsPicking(false)}
                />
              </PopoverContent>
            </Popover>
            <Button
              disabled={isCreating || !target.data}
              size="xs"
              variant="quiet"
              onClick={() => setIsCreating(true)}
            >
              <IconPlus />
              {m.data_model_record_link_new()}
            </Button>
          </>
        )}
      </div>
      {ids.length === 0 && !isCreating ? <p className="flex h-8 items-center px-2 text-xs text-muted-foreground">{m.data_model_record_links_empty()}</p> : null}
      {ids.length > 0 ? (
        <ul className="flex min-w-0 flex-col">
          {shown.map((id) => (
            <DataModelRecordLinksRow
              entryId={id}
              icon={icon}
              isLocked={isReadOnly || (field.required && ids.length === 1)}
              key={id}
              tableKey={field.settings.target_table_key}
              view={view}
              onUnlink={() => onCommit({ patch: { related: { [field.field_key]: ids.filter((linked) => linked !== id) } } })}
            />
          ))}
        </ul>
      ) : null}
      {ids.length > shown.length ? (
        <Button
          className="self-start"
          size="xs"
          variant="quiet"
          onClick={() => setIsAll(true)}
        >{m.data_model_record_links_all({ count: ids.length })}</Button>
      ) : null}
      {isCreating && target.data ? (
        <DataModelRecordCreate
          field={field}
          holder={entry}
          target={target.data}
          view={view}
          onClose={() => setIsCreating(false)}
        />
      ) : null}
      {children}
    </section>
  );
}

interface DataModelRecordLinksRowProps {
  view: DataModelTypes.DataModelRecordView
  tableKey: string
  entryId: number
  icon: string | null
  isLocked: boolean
  onUnlink: () => void
}

function DataModelRecordLinksRow({ view, tableKey, entryId, icon, isLocked, onUnlink }: DataModelRecordLinksRowProps) {
  const linked = useQuery(dataModelEntryQuery({ entryId }));
  const name = linked.data?.name ?? m.data_model_entry_unknown();

  return (
    <li className="flex h-8 min-w-0 items-center gap-1 rounded-md pr-1 hover:bg-muted">
      <DataModelRecordLink
        className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        entryId={entryId}
        tableKey={tableKey}
        title={m.data_model_record_open({ name })}
        view={view}
      >
        <DataModelIconTable className="size-3.5 shrink-0 text-muted-foreground" icon={icon} />
        <span className="flex min-w-0"><DataModelEntryName entryId={entryId} /></span>
      </DataModelRecordLink>
      {isLocked ? null : (
        <Button
          aria-label={m.data_model_record_unlink({ name })}
          className="shrink-0"
          size="icon-xs"
          title={m.data_model_record_unlink({ name })}
          variant="quiet"
          onClick={onUnlink}
        >
          <IconUnlink />
        </Button>
      )}
    </li>
  );
}
