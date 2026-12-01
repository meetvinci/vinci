import { m } from '@repo/i18n/client';
import { Input } from '@repo/ui/input';
import { Label, LabelDescription } from '@repo/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/select';
import { useId } from 'react';
import { match } from 'ts-pattern';
import { dataModelRelationIsDeclared } from '@/services/data-model/data-model-relation.utils';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelTableName } from '@/services/data-model/data-model.utils';
import { DataModelFieldToggle } from './data-model-field-toggle';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataDeselectAction, DataField, DataTable } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelFieldRelationSettingsProps {
  table: DataTable
  field: DataField
  info: DataModelTypes.DataModelRelationInfo
  settings: DataModelTypes.DataModelRelationSettings
  problem: (prefix: string) => ReactNode
  onChange: (settings: DataModelTypes.DataModelRelationSettings) => void
}

export function DataModelFieldRelationSettings({ table, field, info, settings, problem, onChange }: DataModelFieldRelationSettingsProps) {
  const id = useId();
  const here = dataModelTableName({ table, isPlural: false });
  const there = { one: dataModelTableName({ table: info.table, isPlural: false }), many: dataModelTableName({ table: info.table, isPlural: true }) };
  const canReverse = info.kind !== 'list' && !dataModelRelationIsDeclared(info.table.table);
  const change = (next: Partial<DataModelTypes.DataModelRelationSettings>) => onChange({ ...settings, ...next });
  const backField = info.kind === 'list' ? info.table.fields.find((candidate) => candidate.field === info.linkField) : undefined;
  const isRequired = (info.kind === 'link' ? field : backField)?.schema?.is_nullable === false;

  const deleteLabel = (action: DataModelTypes.DataModelOnDelete) => match({ kind: info.kind, action })
    .with({ kind: 'link', action: 'SET NULL' }, () => m.data_model_relation_on_delete_link_empty())
    .with({ kind: 'link', action: 'CASCADE' }, () => m.data_model_relation_on_delete_link_cascade({ entry: here }))
    .with({ kind: 'link' }, () => m.data_model_relation_on_delete_link_refuse())
    .with({ action: 'SET NULL' }, () => m.data_model_relation_on_delete_list_empty())
    .with({ action: 'CASCADE' }, () => m.data_model_relation_on_delete_list_cascade())
    .otherwise(() => m.data_model_relation_on_delete_list_refuse());

  const deselectLabel = (action: DataDeselectAction) => (action === 'delete' ? m.data_model_relation_deselect_delete() : m.data_model_relation_deselect_nullify());
  const onDeleteChoices = DATA_MODEL.onDelete.filter((action) => action !== 'SET NULL' || !isRequired);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">{m.data_model_relation_links_to({ table: there.many })}</p>
      {canReverse ? (
        <>
          <DataModelFieldToggle
            hint={settings.hasReverse || !info.settings.hasReverse
              ? m.data_model_relation_reverse_hint({ from: there.one, to: dataModelTableName({ table, isPlural: true }) })
              : m.data_model_relation_reverse_remove_hint({ field: info.settings.reverseName, table: there.many })}
            isChecked={settings.hasReverse}
            label={m.data_model_relation_reverse({ table: there.many })}
            onChange={(hasReverse) => change({ hasReverse })}
          />
          {settings.hasReverse && !info.settings.hasReverse ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-reverse`}>{m.data_model_relation_name({ table: there.many })}</Label>
              <Input
                required
                autoComplete="off"
                id={`${id}-reverse`}
                maxLength={DATA_MODEL.nameMax}
                value={settings.reverseName}
                onChange={(event) => change({ reverseName: event.target.value })}
              />
            </div>
          ) : null}
        </>
      ) : null}
      {info.kind === 'list' ? <p className="text-xs text-muted-foreground">{m.data_model_relation_list_back({ from: there.one, field: info.settings.reverseName })}</p> : null}
      {settings.onDelete === null ? null : (
        <div className="flex flex-col gap-1.5">
          <Label>{info.kind === 'link' ? m.data_model_relation_on_delete_link({ entry: there.one }) : m.data_model_relation_on_delete_list({ entry: here })}</Label>
          <Select
            items={onDeleteChoices.map((action) => ({ value: action, label: deleteLabel(action) }))}
            value={settings.onDelete}
            onValueChange={(onDelete) => change({ onDelete })}
          >
            <SelectTrigger aria-label={m.data_model_relation_on_delete()}><SelectValue /></SelectTrigger>
            <SelectContent>
              {onDeleteChoices.map((action) => <SelectItem key={action} value={action}>{deleteLabel(action)}</SelectItem>)}
            </SelectContent>
          </Select>
          {problem('schema.on_delete')}
        </div>
      )}
      {settings.deselect === null ? null : (
        <div className="flex flex-col gap-1.5">
          <Label>{m.data_model_relation_deselect()}</Label>
          <Select
            items={(['nullify', 'delete'] as const).map((action) => ({ value: action, label: deselectLabel(action) }))}
            value={settings.deselect}
            onValueChange={(deselect) => change({ deselect })}
          >
            <SelectTrigger aria-label={m.data_model_relation_deselect()}><SelectValue /></SelectTrigger>
            <SelectContent>
              {(['nullify', 'delete'] as const).map((action) => <SelectItem key={action} value={action}>{deselectLabel(action)}</SelectItem>)}
            </SelectContent>
          </Select>
          {isRequired && settings.deselect === 'nullify' ? <LabelDescription>{m.data_model_relation_deselect_required({ field: info.settings.reverseName, table: there.many })}</LabelDescription> : null}
        </div>
      )}
    </div>
  );
}
