import { m } from '@repo/i18n/client';
import { Checkbox } from '@repo/ui/checkbox';
import { cn } from '@repo/ui/cn';
import { useQuery } from '@tanstack/react-query';
import { match, P } from 'ts-pattern';
import { dataModelLinkItems, dataModelLinkTarget } from '@/services/data-model/data-model-link.utils';
import { dataModelTitleOf } from '@/services/data-model/data-model-title.utils';
import { dataModelValueFormat } from '@/services/data-model/data-model-value.utils';
import { dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelChoices, dataModelFieldName, dataModelIsLink, dataModelIsRequired, dataModelKind, dataModelValueIsEmpty, dataModelValueList } from '@/services/data-model/data-model.utils';
import IconExternalLink from '~icons/lucide/external-link';
import { DataModelIconDot } from './data-model-icon';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField } from '@repo/contracts/universal';

interface DataModelCellValueProps {
  entry: DataEntry
  field: DataField
  isReadOnly: boolean
  layout: 'grid' | 'row'
  onCommit: DataModelTypes.DataModelCommit
}

export function DataModelCellValue({ entry, field, isReadOnly, layout, onCommit }: DataModelCellValueProps) {
  const value = entry[field.field];
  const kind = dataModelKind(field);
  const text = dataModelValueFormat({ field, value });

  return match(kind)
    .with('boolean', () => (
      <span className={cn('flex w-full', layout === 'grid' && 'justify-center')}>
        <Checkbox
          aria-label={dataModelFieldName(field)}
          checked={value === true}
          disabled={isReadOnly}
          tabIndex={layout === 'grid' ? -1 : 0}
          onCheckedChange={(isChecked) => onCommit({ [field.field]: isChecked })}
          onClick={(event) => event.stopPropagation()}
        />
      </span>
    ))
    .when(() => dataModelValueIsEmpty(value), () => (dataModelIsRequired(field) ? <DataModelCellValueRequired /> : null))
    .with(P.union('select', 'multi_select'), () => <DataModelCellValueChoices field={field} value={value} />)
    .with('link', 'list', 'many', () => <DataModelCellValueLinks field={field} value={value} />)
    .when(() => dataModelIsLink(text), () => (
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate text-foreground">{text.replace(/^https?:\/\//iu, '')}</span>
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
    .otherwise(() => <span className={cn('truncate text-foreground tabular-nums', kind === 'other' && 'text-muted-foreground')}>{text}</span>);
}

interface DataModelCellValueChoicesProps {
  field: DataField
  value: DataModelTypes.DataModelValue | undefined
}

function DataModelCellValueChoices({ field, value }: DataModelCellValueChoicesProps) {
  const choices = dataModelChoices(field);

  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {dataModelValueList(value).map((item) => {
        const choice = choices.find((candidate) => candidate.value === item);

        return (
          <span className="flex min-w-0 shrink-0 items-center gap-1.5 text-foreground" key={item}>
            <DataModelIconDot color={choice?.color ?? null} />
            <span className="truncate">{choice?.text ?? item}</span>
          </span>
        );
      })}
    </span>
  );
}

interface DataModelCellValueLinksProps {
  field: DataField
  value: DataModelTypes.DataModelValue | undefined
}

function DataModelCellValueLinks({ field, value }: DataModelCellValueLinksProps) {
  const tables = useQuery(dataModelSchemaQuery()).data?.tables ?? [];
  const target = dataModelLinkTarget({ field, tables });

  const linked = dataModelLinkItems({
    field,
    tables,
    value,
  });

  const rest = linked.length - DATA_MODEL.chipsMax;

  return (
    <span className="flex min-w-0 items-center gap-1">
      {linked.slice(0, DATA_MODEL.chipsMax).map((item) => (
        <span className="flex h-5.5 min-w-0 items-center rounded-md border bg-background px-1.5 text-xs text-foreground" key={item.key}>
          <span className="truncate">{target ? dataModelTitleOf({
            table: target.table,
            tables,
            entry: item.entry,
          }) : item.key}</span>
        </span>
      ))}
      {rest > 0 ? (
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {linked.length >= DATA_MODEL.nestedMax ? m.data_model_cell_more_capped({ count: rest }) : m.data_model_cell_more({ count: rest })}
        </span>
      ) : null}
    </span>
  );
}

function DataModelCellValueRequired() {
  return <span className="truncate text-xs text-muted-foreground">{m.data_model_cell_required()}</span>;
}
