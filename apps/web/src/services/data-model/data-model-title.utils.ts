import { dataEntry, dataEntryText } from '@repo/contracts/universal';
import { m } from '@repo/i18n/client';
import { match } from 'ts-pattern';
import { dataModelLinkItems, dataModelLinkTable, dataModelLinkTarget } from './data-model-link.utils';
import { dataModelValueFormat } from './data-model-value.utils';
import { DATA_MODEL } from './data-model.constants';
import { dataModelColumns, dataModelEntryKey, dataModelKind, dataModelPrimaryKey } from './data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataField, DataTable } from '@repo/contracts/universal';

function dataModelTitlePaths(template: string): string[] {
  return [...template.matchAll(DATA_MODEL.templatePattern)].map((found) => found[1]);
}

function dataModelTitleNameField(table: DataTable): DataField | undefined {
  return dataModelColumns(table).find((field) => dataModelKind(field) === 'text');
}

function dataModelTitleFieldsAt({ table, tables }: DataModelTypes.DataModelSchemaTable, depth: number): string[] {
  const key = dataModelPrimaryKey(table)?.field;

  const paths = dataModelTitlePaths(table.meta?.display_template ?? '').flatMap((path) => dataModelTitlePathFields({
    table,
    tables,
    path,
    depth,
  }));

  return [...new Set([key, ...paths, dataModelTitleNameField(table)?.field].flatMap((path) => (path ? [path] : [])))];
}

export function dataModelTitleFields(params: DataModelTypes.DataModelSchemaTable): string[] {
  return dataModelTitleFieldsAt(params, 0);
}

function dataModelTitleLinkFieldsAt({ field, tables }: DataModelTypes.DataModelSchemaField, depth: number): string[] {
  const target = dataModelLinkTarget({ field, tables });

  if (!target) {
    return [field.field];
  }

  const far = depth < DATA_MODEL.titleDepth
    ? dataModelTitleFieldsAt({ table: target.table, tables }, depth + 1)
    : [dataModelPrimaryKey(target.table)?.field ?? ''];

  if (target.kind !== 'many') {
    return far.map((path) => `${field.field}.${path}`);
  }

  return [
    ...(target.junctionKey ? [`${field.field}.${target.junctionKey}`] : []),
    ...far.map((path) => `${field.field}.${target.linkField ?? ''}.${path}`),
  ];
}

function dataModelTitlePathFields({ table, tables, path, depth }: DataModelTypes.DataModelPathParams): string[] {
  const [head = '', ...rest] = path.split('.');
  const field = table.fields.find((candidate) => candidate.field === head);

  if (!field) {
    return [];
  }

  if (rest.length === 0) {
    return field.relation ? dataModelTitleLinkFieldsAt({ field, tables }, depth) : [head];
  }

  const target = field.relation?.type === 'm2o' ? dataModelLinkTable(tables, field.relation.table) : undefined;

  return target ? dataModelTitlePathFields({
    table: target,
    tables,
    path: rest.join('.'),
    depth,
  }).map((inner) => `${head}.${inner}`) : [];
}

export function dataModelTitleRead({ table, tables, fields }: DataModelTypes.DataModelReadParams): string[] {
  const paths = [
    dataModelPrimaryKey(table)?.field,
    ...fields.flatMap((field) => (field.relation ? dataModelTitleLinkFieldsAt({ field, tables }, 0) : [field.field])),
    table.meta?.archive_field,
    ...dataModelTitleFields({ table, tables }),
  ];

  return [...new Set(paths.flatMap((path) => (path ? [path] : [])))];
}

function dataModelTitlePathText({ table, tables, entry, path }: DataModelTypes.DataModelPathTextParams): string {
  const [head = '', ...rest] = path.split('.');
  const field = table.fields.find((candidate) => candidate.field === head);
  const target = field ? dataModelLinkTarget({ field, tables }) : undefined;
  const value = entry[head];

  if (!field) {
    return '';
  }

  if (rest.length > 0) {
    const linked = dataEntry.safeParse(value).data;

    return target && linked ? dataModelTitlePathText({
      table: target.table,
      tables,
      entry: linked,
      path: rest.join('.'),
    }) : '';
  }

  if (field.relation) {
    return target ? dataModelLinkItems({
      field,
      tables,
      value,
    }).map((item) => dataModelTitleOf({
      table: target.table,
      tables,
      entry: item.entry,
    })).join(', ') : '';
  }

  return dataModelValueFormat({ field, value });
}

export function dataModelTitleOf({ table, tables, entry }: DataModelTypes.DataModelTitleParams): string {
  const rendered = (table.meta?.display_template ?? '')
    .replaceAll(DATA_MODEL.templatePattern, (_text, path: string) => dataModelTitlePathText({
      table,
      tables,
      entry,
      path,
    }))
    .replaceAll(/\s+/gu, ' ')
    .trim();

  const name = dataEntryText.safeParse(entry[dataModelTitleNameField(table)?.field ?? '']).data;
  const key = dataModelEntryKey({ table, entry });

  return match({
    rendered,
    name,
    key,
  })
    .when(({ rendered: text }) => text !== '', ({ rendered: text }) => text)
    .when(({ name: text }) => text !== undefined, ({ name: text }) => text ?? '')
    .with({ key: DATA_MODEL.draftKey }, () => m.data_model_entry_unnamed())
    .otherwise(({ key: text }) => text);
}
