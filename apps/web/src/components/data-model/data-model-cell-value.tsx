import { m } from '@repo/i18n/client';
import { Checkbox } from '@repo/ui/checkbox';
import { cn } from '@repo/ui/cn';
import { useQuery } from '@tanstack/react-query';
import { match, P } from 'ts-pattern';
import { dataModelTablesQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelValueFormat, dataModelValueIsEmpty, dataModelValueLinks, dataModelValueOptions } from '@/services/data-model/data-model.utils';
import IconExternalLink from '~icons/lucide/external-link';
import { DataModelEntryName } from './data-model-entry-name';
import { DataModelIconDot, DataModelIconTable } from './data-model-icon';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField } from '@repo/contracts/universal';

interface DataModelCellValueProps {
  entry: DataEntry
  field: DataField | null
  isReadOnly: boolean
  layout: 'grid' | 'row'
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
}

export function DataModelCellValue({ entry, field, isReadOnly, layout, onCommit }: DataModelCellValueProps) {
  if (!field) {
    return entry.name
      ? <span className="truncate font-medium text-foreground">{entry.name}</span>
      : <span className="truncate text-muted-foreground">{m.data_model_entry_name_placeholder()}</span>;
  }

  const value = entry.values[field.field_key];
  const text = dataModelValueFormat({ kind: field.kind, value });

  return match(field)
    .with({ kind: 'relation' }, (relation) => <DataModelCellValueLinks entry={entry} field={relation} />)
    .with({ kind: 'boolean' }, () => (
      <span className={cn('flex w-full', layout === 'grid' && 'justify-center')}>
        <Checkbox
          aria-label={field.label}
          checked={value === true}
          disabled={isReadOnly}
          tabIndex={layout === 'grid' ? -1 : 0}
          onCheckedChange={(isChecked) => onCommit({ patch: { values: { [field.field_key]: isChecked } } })}
          onClick={(event) => event.stopPropagation()}
        />
      </span>
    ))
    .when(() => dataModelValueIsEmpty(value), () => (field.required ? <DataModelCellValueRequired /> : null))
    .with({ kind: P.union('select', 'multi_select') }, (choice) => <DataModelCellValueOptions field={choice} value={value} />)
    .when(() => field.kind === 'url' && /^https?:\/\//iu.test(text), () => (
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate text-foreground">{text.replace(/^https?:\/\//u, '')}</span>
        <a
          aria-label={m.data_model_cell_open_link()}
          className="shrink-0 rounded-sm p-0.5 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
          href={text}
          rel="noreferrer"
          tabIndex={-1}
          target="_blank"
          title={m.data_model_cell_open_link()}
          onClick={(event) => event.stopPropagation()}
        >
          <IconExternalLink className="size-3.5" />
        </a>
      </span>
    ))
    .otherwise(() => <span className="truncate text-foreground tabular-nums">{text}</span>);
}

interface DataModelCellValueOptionsProps {
  field: DataModelTypes.DataModelChoiceField
  value: DataModelTypes.DataModelValue | undefined
}

function DataModelCellValueOptions({ field, value }: DataModelCellValueOptionsProps) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {dataModelValueOptions(value).map((item) => {
        const option = field.settings.options.find((candidate) => candidate.value === item);

        return (
          <span className="flex min-w-0 shrink-0 items-center gap-1.5 text-foreground" key={item}>
            <DataModelIconDot color={option?.color} />
            <span className="truncate">{option?.label ?? item}</span>
          </span>
        );
      })}
    </span>
  );
}

interface DataModelCellValueLinksProps {
  entry: DataEntry
  field: DataModelTypes.DataModelRelationField
}

function DataModelCellValueLinks({ entry, field }: DataModelCellValueLinksProps) {
  const tables = useQuery(dataModelTablesQuery());
  const ids = dataModelValueLinks(entry.related[field.field_key]);
  const icon = tables.data?.find((table) => table.table_key === field.settings.target_table_key)?.icon ?? null;

  if (ids.length === 0) {
    return field.required ? <DataModelCellValueRequired /> : null;
  }

  return (
    <span className="flex min-w-0 items-center gap-1">
      {ids.slice(0, DATA_MODEL.chipsMax).map((id) => (
        <span className="flex h-5.5 min-w-0 items-center gap-1 rounded-md border bg-background px-1.5 text-xs text-foreground" key={id}>
          <DataModelIconTable className="size-3 shrink-0 text-muted-foreground" icon={icon} />
          <DataModelEntryName entryId={id} />
        </span>
      ))}
      {ids.length > DATA_MODEL.chipsMax ? (
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{m.data_model_cell_more({ count: ids.length - DATA_MODEL.chipsMax })}</span>
      ) : null}
    </span>
  );
}

function DataModelCellValueRequired() {
  return <span className="truncate text-xs text-muted-foreground">{m.data_model_cell_required()}</span>;
}
