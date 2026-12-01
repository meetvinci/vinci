import { dataEntry, dataEntryKey } from '@repo/contracts/universal';
import { match } from 'ts-pattern';
import { dataModelPrimaryKey } from './data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField, DataTable } from '@repo/contracts/universal';

export function dataModelLinkTable(tables: DataTable[], tableKey: string): DataTable | undefined {
  return tables.find((table) => table.table === tableKey);
}

export function dataModelLinkTarget({ field, tables }: DataModelTypes.DataModelSchemaField): DataModelTypes.DataModelRelationTarget | undefined {
  const { relation } = field;
  const table = relation ? dataModelLinkTable(tables, relation.table) : undefined;

  if (!relation || !table) {
    return undefined;
  }

  return match(relation)
    .returnType<DataModelTypes.DataModelRelationTarget>()
    .with({ type: 'm2m' }, (many) => {
      const junction = dataModelLinkTable(tables, many.junction.table);

      return {
        table,
        kind: 'many',
        linkField: many.junction.junction_field,
        junctionKey: junction ? dataModelPrimaryKey(junction)?.field ?? null : null,
      };
    })
    .with({ type: 'o2m' }, (list) => ({
      table,
      kind: 'list',
      linkField: list.many_field,
      junctionKey: null,
    }))
    .otherwise(() => ({
      table,
      kind: 'link',
      linkField: null,
      junctionKey: null,
    }));
}

function dataModelLinkRead(item: DataModelTypes.DataModelValue | undefined, keyField: string): DataEntry | undefined {
  const key = dataEntryKey.safeParse(item).data;

  return key === undefined ? dataEntry.safeParse(item).data : { [keyField]: key };
}

export function dataModelLinkItems({ field, tables, value }: DataModelTypes.DataModelLinkedParams): DataModelTypes.DataModelLinked[] {
  const target = dataModelLinkTarget({ field, tables });
  const keyField = target ? dataModelPrimaryKey(target.table)?.field ?? '' : '';
  const items = Array.isArray(value) ? value : [value];

  return items.flatMap((item) => {
    const outer = dataModelLinkRead(item, keyField);
    const entry = target?.kind === 'many' ? dataModelLinkRead(outer?.[target.linkField ?? ''], keyField) : outer;
    const key = dataEntryKey.safeParse(entry?.[keyField]).data;

    if (!outer || !entry || key === undefined) {
      return [];
    }

    return [{
      key: String(key),
      removeKey: target?.kind === 'many' ? outer[target.junctionKey ?? ''] ?? null : key,
      entry,
    }];
  });
}

function dataModelLinkManyShown(target: DataModelTypes.DataModelRelationTarget, linked: DataModelTypes.DataModelLinked[]): DataEntry[] {
  return linked.map((item) => ({ [target.junctionKey ?? '']: item.removeKey, [target.linkField ?? '']: item.entry }));
}

export function dataModelLinkAdd({ target, field, linked, entry }: DataModelTypes.DataModelLinkAdd): DataModelTypes.DataModelEntryWrite {
  const keyField = dataModelPrimaryKey(target.table)?.field ?? '';
  const key = entry[keyField] ?? null;

  return match(target.kind)
    .returnType<DataModelTypes.DataModelEntryWrite>()
    .with('link', () => ({ data: { [field.field]: key }, shown: { [field.field]: entry } }))
    .with('list', () => ({
      data: { [field.field]: { update: [{ [keyField]: key }] } },
      shown: { [field.field]: [...linked.map((item) => item.entry), entry] },
    }))
    .with('many', () => ({
      data: { [field.field]: { create: [{ [target.linkField ?? '']: key }] } },
      shown: { [field.field]: [...dataModelLinkManyShown(target, linked), { [target.linkField ?? '']: entry }] },
    }))
    .exhaustive();
}

export function dataModelLinkRemove({ target, field, linked, item }: DataModelTypes.DataModelLinkRemove): DataModelTypes.DataModelEntryWrite {
  const kept = linked.filter((candidate) => candidate.key !== item.key);

  return match(target.kind)
    .returnType<DataModelTypes.DataModelEntryWrite>()
    .with('link', () => ({ data: { [field.field]: null } }))
    .with('list', () => ({ data: { [field.field]: { delete: [item.removeKey] } }, shown: { [field.field]: kept.map((candidate) => candidate.entry) } }))
    .with('many', () => ({ data: { [field.field]: { delete: [item.removeKey] } }, shown: { [field.field]: dataModelLinkManyShown(target, kept) } }))
    .exhaustive();
}

export function dataModelLinkCreate({ target, field, data }: DataModelTypes.DataModelLinkCreate): DataModelTypes.DataModelEntryWrite {
  return match(target.kind)
    .returnType<DataModelTypes.DataModelEntryWrite>()
    .with('link', () => ({ data: { [field.field]: data }, shown: {} }))
    .with('list', () => ({ data: { [field.field]: { create: [data] } }, shown: {} }))
    .with('many', () => ({ data: { [field.field]: { create: [{ [target.linkField ?? '']: data }] } }, shown: {} }))
    .exhaustive();
}

export function dataModelLinkDeletes(field: DataField): boolean {
  return field.relation?.type === 'o2m' && field.relation.one_deselect_action === 'delete';
}
