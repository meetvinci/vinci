import { getLocale } from '@repo/i18n/runtime';
import { match } from 'ts-pattern';
import { dataModelLinkTable, dataModelLinkTarget } from './data-model-link.utils';
import { DATA_MODEL } from './data-model.constants';
import { dataModelFieldName, dataModelKey } from './data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type * as UniversalTypes from '@repo/contracts/universal';

export function dataModelRelationIsDeclared(tableKey: string): boolean {
  return DATA_MODEL.declaredTables.some((key) => key === tableKey);
}

function dataModelRelationKey(label: string, table: UniversalTypes.DataTable | undefined, taken: string[] = []): string {
  return dataModelKey({
    label,
    taken: [...(table?.fields.map((field) => field.field) ?? []), ...taken],
    fallback: 'field',
    max: DATA_MODEL.fieldKeyMax,
  });
}

export function dataModelRelationBody({ table, tables, draft }: DataModelTypes.DataModelRelationBodyParams): DataModelTypes.DataModelRelationCreate {
  const target = dataModelLinkTable(tables, draft.target);
  const field = dataModelRelationKey(draft.name, table);
  const reverse = dataModelRelationKey(draft.reverseName, target, target?.table === table.table ? [field] : []);
  const hasReverse = draft.hasReverse && !dataModelRelationIsDeclared(draft.target);

  const common = {
    table: table.table,
    field,
    related_table: draft.target,
    meta: { translations: [{ language: getLocale(), translation: draft.name.trim() }] },
  };

  return match(draft.kind)
    .returnType<DataModelTypes.DataModelRelationCreate>()
    .with('link', () => ({
      ...common,
      kind: 'm2o',
      reverse_field: hasReverse ? reverse : undefined,
      schema: draft.isRequired ? { is_nullable: false } : undefined,
    }))
    .with('list', () => ({ ...common, kind: 'o2m', related_field: reverse }))
    .with('many', () => ({ ...common, kind: 'm2m', reverse_field: hasReverse ? reverse : undefined }))
    .exhaustive();
}

function dataModelRelationOnDelete(action: UniversalTypes.DataOnDelete | null | undefined): DataModelTypes.DataModelOnDelete | null {
  return match(action)
    .with('SET NULL', 'SET DEFAULT', () => 'SET NULL' as const)
    .with('CASCADE', () => 'CASCADE' as const)
    .with('NO ACTION', 'RESTRICT', () => 'NO ACTION' as const)
    .otherwise(() => null);
}

function dataModelRelationFind(relations: UniversalTypes.DataRelation[], tableKey: string, fieldKey: string): UniversalTypes.DataRelation | undefined {
  return relations.find((item) => item.table === tableKey && item.field === fieldKey);
}

function dataModelRelationReverseName(table: UniversalTypes.DataTable, fieldKey: string | null | undefined): string {
  const reverse = fieldKey ? table.fields.find((candidate) => candidate.field === fieldKey) : undefined;

  return reverse ? dataModelFieldName(reverse) : '';
}

export function dataModelRelationInfo(params: DataModelTypes.DataModelRelationInfoParams): DataModelTypes.DataModelRelationInfo | undefined {
  const { field, tables, relations } = params;
  const target = dataModelLinkTarget({ field, tables });
  const relation = field.relation;

  if (!target || !relation) {
    return undefined;
  }

  return match(relation)
    .returnType<DataModelTypes.DataModelRelationInfo>()
    .with({ type: 'm2m' }, (many) => {
      const reverseKey = dataModelRelationFind(relations, many.junction.table, many.junction.junction_field)?.meta?.one_field ?? null;

      return {
        ...target,
        reverseKey,
        patch: { tableKey: many.junction.table, fieldKey: many.junction.junction_field },
        settings: {
          hasReverse: reverseKey !== null,
          reverseName: dataModelRelationReverseName(target.table, reverseKey),
          onDelete: null,
          deselect: null,
        },
      };
    })
    .with({ type: 'o2m' }, (list) => ({
      ...target,
      reverseKey: list.many_field,
      patch: { tableKey: list.table, fieldKey: list.many_field },
      settings: {
        hasReverse: true,
        reverseName: dataModelRelationReverseName(target.table, list.many_field),
        onDelete: dataModelRelationOnDelete(dataModelRelationFind(relations, list.table, list.many_field)?.schema?.on_delete),
        deselect: list.one_deselect_action,
      },
    }))
    .otherwise(() => {
      const found = dataModelRelationFind(relations, field.table, field.field);
      const reverseKey = found?.meta?.one_field ?? null;

      return {
        ...target,
        reverseKey,
        patch: { tableKey: field.table, fieldKey: field.field },
        settings: {
          hasReverse: reverseKey !== null,
          reverseName: dataModelRelationReverseName(target.table, reverseKey),
          onDelete: dataModelRelationOnDelete(found?.schema?.on_delete),
          deselect: null,
        },
      };
    });
}

export function dataModelRelationChanges({ info, draft }: DataModelTypes.DataModelRelationChangesParams): DataModelTypes.DataModelRelationUpdate | undefined {
  const initial = info.settings;
  const canReverse = info.kind !== 'list' && !dataModelRelationIsDeclared(info.table.table);

  const reverse = match({
    canReverse,
    has: draft.hasReverse,
    had: initial.hasReverse,
  })
    .with({ canReverse: false }, () => undefined)
    .with({ has: true, had: false }, () => dataModelRelationKey(draft.reverseName, info.table))
    .with({ has: false, had: true }, () => null)
    .otherwise(() => undefined);

  const onDelete = draft.onDelete !== null && draft.onDelete !== initial.onDelete ? draft.onDelete : undefined;
  const deselect = draft.deselect !== null && draft.deselect !== initial.deselect ? draft.deselect : undefined;

  if (!info.patch || (reverse === undefined && onDelete === undefined && deselect === undefined)) {
    return undefined;
  }

  return {
    ...info.patch,
    schema: onDelete ? { on_delete: onDelete } : undefined,
    meta: reverse === undefined && deselect === undefined ? undefined : { one_field: reverse, one_deselect_action: deselect },
  };
}
