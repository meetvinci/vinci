import { m } from '@repo/i18n/client';
import { ConfirmationDialog } from '@repo/ui/alert-dialog';
import { Button } from '@repo/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelLinkCreate, dataModelLinkDeletes, dataModelLinkItems, dataModelLinkRemove, dataModelLinkTarget } from '@/services/data-model/data-model-link.utils';
import { dataModelRelationIsDeclared } from '@/services/data-model/data-model-relation.utils';
import { dataModelTitleOf } from '@/services/data-model/data-model-title.utils';
import { dataModelEntryCache, dataModelEntryUpdate } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelEntryKey, dataModelFieldName, dataModelKind } from '@/services/data-model/data-model.utils';
import IconLink from '~icons/lucide/link';
import IconPlus from '~icons/lucide/plus';
import IconTrash from '~icons/lucide/trash-2';
import IconUnlink from '~icons/lucide/unlink';
import { DataModelEntryCreate } from './data-model-entry-create';
import { DataModelEntryLink } from './data-model-entry-link';
import { DataModelIconKind, DataModelIconTable } from './data-model-icon';
import { DataModelRelationPicker } from './data-model-relation-picker';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField, DataTable } from '@repo/contracts/universal';

interface DataModelEntryLinksProps {
  table: DataTable
  tables: DataTable[]
  entry: DataEntry
  field: DataField
  fields: string[]
  view: DataModelTypes.DataModelEntryView
  isReadOnly: boolean
  failure: DataModelTypes.DataModelEntryFailure | undefined
  onCommit: DataModelTypes.DataModelCommit
  onRetry: (failure: DataModelTypes.DataModelEntryFailure) => void
}

export function DataModelEntryLinks({ table, tables, entry, field, fields, view, isReadOnly, failure, onCommit, onRetry }: DataModelEntryLinksProps) {
  const queryClient = useQueryClient();
  const [isPicking, setIsPicking] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isAll, setIsAll] = useState(false);
  const [removing, setRemoving] = useState<DataModelTypes.DataModelLinked | null>(null);
  const target = dataModelLinkTarget({ field, tables });

  const linked = dataModelLinkItems({
    field,
    tables,
    value: entry[field.field],
  });

  const shown = isAll ? linked : linked.slice(0, DATA_MODEL.linksMax);
  const deletes = dataModelLinkDeletes(field);
  const isDeclared = target ? dataModelRelationIsDeclared(target.table.table) : true;
  const name = dataModelFieldName(field);
  const entryKey = dataModelEntryKey({ table, entry });

  const titleOf = (item: DataModelTypes.DataModelLinked) => (target ? dataModelTitleOf({
    table: target.table,
    tables,
    entry: item.entry,
  }) : item.key);

  const create = useMutation({
    mutationFn: (data: DataModelTypes.DataModelEntryData) => dataModelEntryUpdate({
      tableKey: table.table,
      entryKey,
      fields,
      data: target ? dataModelLinkCreate({
        target,
        field,
        data,
      }) : {},
    }),
    onSuccess: async (saved) => {
      dataModelEntryCache(queryClient, {
        tableKey: table.table,
        entryKey,
        change: (current) => ({ ...current, ...saved }),
      });
      setIsCreating(false);
      await Promise.all([DATA_MODEL.entriesKey, DATA_MODEL.entryKey, DATA_MODEL.pickerKey].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });

  const remove = (item: DataModelTypes.DataModelLinked) => {
    if (!target) {
      return;
    }

    const write = dataModelLinkRemove({
      target,
      field,
      linked,
      item,
    });

    onCommit(write.data, write.shown);
  };

  return (
    <section className="flex min-w-0 flex-col">
      <div className="flex h-8 min-w-0 items-center gap-1.5 px-2">
        <DataModelIconKind className="size-3.5 shrink-0 text-muted-foreground" kind={dataModelKind(field)} />
        <h3 className="truncate text-sm font-semibold text-foreground">{name}</h3>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {linked.length >= DATA_MODEL.nestedMax ? m.data_model_record_links_count_capped({ count: linked.length }) : linked.length}
        </span>
        <span className="flex-1" />
        {isReadOnly || !target ? null : (
          <>
            <Popover open={isPicking} onOpenChange={setIsPicking}>
              <PopoverTrigger render={<Button size="xs" variant="quiet" />}>
                <IconLink />
                {m.data_model_record_link_existing()}
              </PopoverTrigger>
              <PopoverContent
                align="end"
                arrow={false}
                className="w-80 p-0"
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
            {isDeclared ? null : (
              <Button
                disabled={isCreating}
                size="xs"
                variant="quiet"
                onClick={() => setIsCreating(true)}
              >
                <IconPlus />
                {m.data_model_record_link_new()}
              </Button>
            )}
          </>
        )}
      </div>
      {linked.length === 0 && !isCreating ? <p className="flex h-8 items-center px-2 text-xs text-muted-foreground">{m.data_model_record_links_empty()}</p> : null}
      {shown.length > 0 ? (
        <ul className="flex min-w-0 flex-col">
          {shown.map((item) => {
            const title = titleOf(item);

            return (
              <li className="flex h-8 min-w-0 items-center gap-1 rounded-md pr-1 hover:bg-muted" key={item.key}>
                {isDeclared || !target ? (
                  <span className="flex h-8 min-w-0 flex-1 items-center gap-1.5 px-2 text-sm text-foreground">
                    <DataModelIconTable className="size-3.5 shrink-0 text-muted-foreground" icon={target?.table.meta?.icon ?? null} />
                    <span className="truncate">{title}</span>
                  </span>
                ) : (
                  <DataModelEntryLink
                    className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    entryKey={item.key}
                    tableKey={target.table.table}
                    title={m.data_model_record_open({ name: title })}
                    view={view}
                  >
                    <DataModelIconTable className="size-3.5 shrink-0 text-muted-foreground" icon={target.table.meta?.icon ?? null} />
                    <span className="truncate">{title}</span>
                  </DataModelEntryLink>
                )}
                {isReadOnly || item.removeKey === null ? null : (
                  <Button
                    aria-label={deletes ? m.data_model_record_delete_linked({ name: title }) : m.data_model_record_unlink({ name: title })}
                    className="shrink-0"
                    size="icon-xs"
                    title={deletes ? m.data_model_record_delete_linked({ name: title }) : m.data_model_record_unlink({ name: title })}
                    variant="quiet"
                    onClick={() => (deletes ? setRemoving(item) : remove(item))}
                  >
                    {deletes ? <IconTrash /> : <IconUnlink />}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {linked.length > shown.length ? (
        <Button
          className="self-start"
          size="xs"
          variant="quiet"
          onClick={() => setIsAll(true)}
        >{m.data_model_record_links_all({ count: linked.length })}</Button>
      ) : null}
      {linked.length >= DATA_MODEL.nestedMax ? <p className="px-2 text-xs text-muted-foreground">{m.data_model_record_links_capped({ count: linked.length })}</p> : null}
      {isCreating && target ? (
        <DataModelEntryCreate
          error={create.error}
          isPending={create.isPending}
          tables={tables}
          target={target}
          view={view}
          onCancel={() => setIsCreating(false)}
          onSubmit={(data) => create.mutate(data)}
        />
      ) : null}
      {failure ? (
        <div className="px-2 pt-1">
          <DataProblem
            error={failure.error}
            failed={m.data_model_entry_save_failed({ field: name })}
            variant="inline"
          >
            <Button
              size="xs"
              variant="outline"
              onClick={() => onRetry(failure)}
            >{m.data_try_again()}</Button>
          </DataProblem>
        </div>
      ) : null}
      {removing ? (
        <ConfirmationDialog
          confirmLabel={m.data_model_relation_delete()}
          pending={false}
          size="md"
          title={m.data_model_entry_delete_title({ name: titleOf(removing) })}
          variant="destructive"
          onConfirm={() => {
            remove(removing);
            setRemoving(null);
          }}
          onOpenChange={(isOpen) => !isOpen && setRemoving(null)}
        >
          {m.data_model_record_delete_linked_description({ field: name })}
        </ConfirmationDialog>
      ) : null}
    </section>
  );
}
