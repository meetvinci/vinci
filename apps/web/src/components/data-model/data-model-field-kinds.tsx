import { m } from '@repo/i18n/client';
import { Item, ItemContent, ItemDescription, ItemGroup, ItemLink, ItemMedia, ItemTitle } from '@repo/ui/item';
import { match } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelLabelKind } from '@/services/data-model/data-model.utils';
import { DataModelIconKind } from './data-model-icon';
import type { DataModelNewKind, DataModelRelationKind } from '@/types/data-model.types';

interface DataModelFieldKindsProps {
  onPick: (kind: DataModelNewKind | DataModelRelationKind) => void
}

export function DataModelFieldKinds({ onPick }: DataModelFieldKindsProps) {
  const hint = (kind: DataModelNewKind | DataModelRelationKind) => match(kind)
    .with('text', () => m.data_model_kind_text_hint())
    .with('long_text', () => m.data_model_kind_long_text_hint())
    .with('integer', () => m.data_model_kind_integer_hint())
    .with('decimal', () => m.data_model_kind_decimal_hint())
    .with('boolean', () => m.data_model_kind_boolean_hint())
    .with('date', () => m.data_model_kind_date_hint())
    .with('datetime', () => m.data_model_kind_datetime_hint())
    .with('select', () => m.data_model_kind_select_hint())
    .with('multi_select', () => m.data_model_kind_multi_select_hint())
    .with('link', () => m.data_model_kind_link_hint())
    .with('list', () => m.data_model_kind_list_hint())
    .with('many', () => m.data_model_kind_many_hint())
    .exhaustive();

  const item = (kind: DataModelNewKind | DataModelRelationKind) => (
    <Item key={kind} size="sm">
      <ItemMedia><DataModelIconKind kind={kind} /></ItemMedia>
      <ItemContent>
        <ItemTitle>
          <ItemLink
            render={(
              <button
                aria-label={dataModelLabelKind(kind)}
                type="button"
                onClick={() => onPick(kind)}
              />
            )}
          >
            {dataModelLabelKind(kind)}
          </ItemLink>
        </ItemTitle>
        <ItemDescription>{hint(kind)}</ItemDescription>
      </ItemContent>
    </Item>
  );

  return (
    <div className="flex flex-col gap-3">
      <ItemGroup>{DATA_MODEL.kinds.map(item)}</ItemGroup>
      <div className="flex flex-col gap-1">
        <h3 className="px-2 text-sm font-medium text-foreground">{m.data_model_kind_relation()}</h3>
        <p className="px-2 text-xs text-muted-foreground">{m.data_model_kind_relation_hint()}</p>
        <ItemGroup>{DATA_MODEL.relationKinds.map(item)}</ItemGroup>
      </div>
    </div>
  );
}
