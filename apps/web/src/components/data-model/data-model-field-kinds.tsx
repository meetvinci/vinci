import { m } from '@repo/i18n/client';
import { Item, ItemContent, ItemDescription, ItemGroup, ItemLink, ItemMedia, ItemTitle } from '@repo/ui/item';
import { match } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelLabelKind } from '@/services/data-model/data-model.utils';
import { DataModelIconKind } from './data-model-icon';
import type { DataModelKind } from '@/types/data-model.types';

interface DataModelFieldKindsProps {
  onPick: (kind: DataModelKind) => void
}

export function DataModelFieldKinds({ onPick }: DataModelFieldKindsProps) {
  const hint = (kind: DataModelKind) => match(kind)
    .with('text', () => m.data_model_kind_text_hint())
    .with('number', () => m.data_model_kind_number_hint())
    .with('boolean', () => m.data_model_kind_boolean_hint())
    .with('date', () => m.data_model_kind_date_hint())
    .with('datetime', () => m.data_model_kind_datetime_hint())
    .with('url', () => m.data_model_kind_url_hint())
    .with('select', () => m.data_model_kind_select_hint())
    .with('multi_select', () => m.data_model_kind_multi_select_hint())
    .with('relation', () => m.data_model_kind_relation_hint())
    .exhaustive();

  return (
    <ItemGroup>
      {DATA_MODEL.kinds.map((kind) => (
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
      ))}
    </ItemGroup>
  );
}
