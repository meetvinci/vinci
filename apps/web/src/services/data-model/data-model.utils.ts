import { dataChoices, dataEntryKey, dataEntryKeys, dataEntryText } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { m } from '@repo/i18n/client';
import { getLocale } from '@repo/i18n/runtime';
import { match, P } from 'ts-pattern';
import { DATA_MODEL } from './data-model.constants';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataField, DataTable } from '@repo/contracts/universal';

function dataModelTitle(key: string): string {
  return key.split('_').filter((word) => word !== '').map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`).join(' ');
}

export function dataModelTranslation<T extends { language: string }>(translations: T[] | null | undefined): T | undefined {
  const locale = getLocale().toLowerCase();
  const language = locale.split('-').at(0);
  const list = translations ?? [];

  return list.find((item) => item.language.toLowerCase() === locale)
    ?? list.find((item) => item.language.toLowerCase().split('-').at(0) === language)
    ?? list.at(0);
}

export function dataModelTableName({ table, isPlural }: DataModelTypes.DataModelTableNameParams): string {
  const names = dataModelTranslation(table.meta?.translations);
  const name = (isPlural ? names?.plural ?? names?.singular : names?.singular ?? names?.plural)?.trim() ?? '';

  return name === '' ? dataModelTitle(table.table) : name;
}

export function dataModelFieldName(field: DataField): string {
  const name = dataModelTranslation(field.meta?.translations)?.translation?.trim() ?? '';

  return name === '' ? dataModelTitle(field.field) : name;
}

export function dataModelTableRenamed({ translations, singular, plural }: DataModelTypes.DataModelTableRename) {
  const language = getLocale();

  return [...(translations ?? []).filter((item) => item.language !== language), { language, singular, plural }];
}

export function dataModelFieldRenamed({ translations, name }: DataModelTypes.DataModelFieldRename) {
  const language = getLocale();

  return [...(translations ?? []).filter((item) => item.language !== language), { language, translation: name }];
}

function dataModelIsListed(table: DataTable): boolean {
  return table.meta?.hidden !== true && !DATA_MODEL.declaredTables.some((key) => key === table.table);
}

export function dataModelTables(tables: DataTable[]): DataTable[] {
  return tables
    .filter(dataModelIsListed)
    .sort((one, other) => (one.meta?.sort ?? Number.MAX_SAFE_INTEGER) - (other.meta?.sort ?? Number.MAX_SAFE_INTEGER) || one.table.localeCompare(other.table));
}

export function dataModelFields(table: DataTable): DataField[] {
  return [...table.fields].sort((one, other) => (one.meta?.sort ?? Number.MAX_SAFE_INTEGER) - (other.meta?.sort ?? Number.MAX_SAFE_INTEGER));
}

export function dataModelPrimaryKey(table: DataTable): DataField | undefined {
  return table.fields.find((field) => field.schema?.is_primary_key === true);
}

function dataModelIsFilled(field: DataField): boolean {
  return (field.meta?.special ?? []).some((special) => DATA_MODEL.filledSpecials.some((filled) => filled === special));
}

function dataModelIsTypedKey(field: DataField): boolean {
  return field.schema?.is_primary_key === true && ! field.schema.has_auto_increment && !(field.meta?.special ?? []).includes('uuid');
}

export function dataModelColumns(table: DataTable): DataField[] {
  return dataModelFields(table).filter((field) => (field.schema?.is_primary_key === true ? dataModelIsTypedKey(field) : field.meta?.hidden !== true));
}

export function dataModelHiddenFields(table: DataTable): DataField[] {
  return dataModelFields(table).filter((field) => field.meta?.hidden === true && field.schema?.is_primary_key !== true);
}

export function dataModelReadFields(table: DataTable): string[] {
  const fields = [dataModelPrimaryKey(table)?.field, ...dataModelColumns(table).map((field) => field.field), table.meta?.archive_field];

  return [...new Set(fields.flatMap((field) => (field ? [field] : [])))];
}

export function dataModelKind(field: DataField): DataModelTypes.DataModelKind {
  return match(field)
    .returnType<DataModelTypes.DataModelKind>()
    .with({ relation: P.nonNullable }, () => 'relation')
    .with({ type: 'string', meta: { interface: 'select-dropdown' } }, () => 'select')
    .with({ type: 'json', meta: { interface: 'select-multiple-dropdown' } }, () => 'multi_select')
    .with({ type: 'string' }, () => 'text')
    .with({ type: 'text' }, () => 'long_text')
    .with({ type: P.union('integer', 'bigInteger') }, () => 'integer')
    .with({ type: 'decimal' }, () => 'decimal')
    .with({ type: 'boolean' }, () => 'boolean')
    .with({ type: 'date' }, () => 'date')
    .with({ type: P.union('timestamp', 'dateTime') }, () => 'datetime')
    .otherwise(() => 'other');
}

export function dataModelIsRequired(field: DataField): boolean {
  return field.schema?.is_nullable === false
    && field.schema.default_value === null
    && !field.schema.has_auto_increment
    && !dataModelIsFilled(field)
    && !(field.meta?.special ?? []).includes('uuid');
}

export function dataModelCanEdit(field: DataField, isNew: boolean): boolean {
  const kind = dataModelKind(field);

  return kind !== 'relation'
    && kind !== 'other'
    && field.meta?.readonly !== true
    && !dataModelIsFilled(field)
    && (field.schema?.is_primary_key !== true || isNew);
}

export function dataModelEntryKey({ table, entry }: DataModelTypes.DataModelEntryRow): string {
  const key = dataEntryKey.safeParse(entry[dataModelPrimaryKey(table)?.field ?? '']).data;

  return key === undefined ? DATA_MODEL.draftKey : String(key);
}

export function dataModelEntryName({ table, entry }: DataModelTypes.DataModelEntryRow): string {
  const name = dataModelColumns(table)
    .filter((field) => dataModelKind(field) === 'text')
    .map((field) => dataEntryText.safeParse(entry[field.field]).data)
    .find((text) => text !== undefined);

  const key = dataModelEntryKey({ table, entry });

  return name ?? (key === DATA_MODEL.draftKey ? m.data_model_entry_unnamed() : key);
}

export function dataModelChoices(field: DataField): DataModelTypes.DataModelChoice[] {
  return (dataChoices.safeParse(field.meta?.options).data?.choices ?? []).map((choice) => {
    const value = String(dataEntryKey.safeParse(choice.value).data ?? JSON.stringify(choice.value));

    return {
      text: choice.text ?? value,
      value,
      color: choice.color ?? null,
    };
  });
}

export function dataModelArchiveValue(table: DataTable, isArchived: boolean): DataModelTypes.DataModelValue {
  const field = table.fields.find((candidate) => candidate.field === table.meta?.archive_field);
  const value = (isArchived ? table.meta?.archive_value : table.meta?.unarchive_value) ?? null;

  return match(field?.type)
    .with('boolean', () => value === 'true')
    .with('integer', 'bigInteger', 'decimal', 'float', () => (value === null ? null : Number(value)))
    .otherwise(() => value);
}

export function dataModelIsArchived({ table, entry }: DataModelTypes.DataModelEntryRow): boolean {
  const archive = table.meta?.archive_field;

  return archive !== null && archive !== undefined && entry[archive] === dataModelArchiveValue(table, true);
}

export function dataModelValueIsEmpty(value: DataModelTypes.DataModelValue | undefined): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

export function dataModelValueList(value: DataModelTypes.DataModelValue | undefined): string[] {
  const items = dataEntryKeys.safeParse(Array.isArray(value) ? value : [value]).data ?? [];

  return items.map(String);
}

export function dataModelIsLink(text: string): boolean {
  return /^https?:\/\/\S+$/iu.test(text) && URL.canParse(text);
}

export function dataModelKey({ label, taken, fallback, max }: DataModelTypes.DataModelKeyParams): string {
  const slug = label
    .normalize('NFKD')
    .replace(/[̀-ͯ]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '');

  const base = match(slug)
    .with('', () => fallback)
    .when((value) => /^[a-z]/u.test(value), (value) => value)
    .otherwise((value) => `${fallback}_${value}`);

  const stem = base.slice(0, max - 5).replace(/_+$/u, '');
  const candidates = [stem, ...Array.from({ length: 9999 }, (_, index) => `${stem}_${String(index + 2)}`)];

  return candidates.find((candidate) => !taken.includes(candidate)) ?? stem;
}

export function dataModelSwapped<T>({ items, index, other }: DataModelTypes.DataModelSwapParams<T>): T[] {
  return items.map((item, position) => {
    if (position === index) {
      return items[other] ?? item;
    }

    return position === other ? items[index] ?? item : item;
  });
}

export function dataModelChoiceAdded({ choices, text }: DataModelTypes.DataModelChoiceAdd): DataModelTypes.DataModelChoice[] {
  const name = text.trim();

  return name === '' ? choices : [...choices, {
    value: dataModelKey({
      label: name,
      taken: choices.map((choice) => choice.value),
      fallback: 'choice',
      max: DATA_MODEL.textMax,
    }),
    text: name,
    color: DATA_MODEL.colors[choices.length % DATA_MODEL.colors.length]?.hex ?? null,
  }];
}

export function dataModelProblemPath(error: Error | null): string {
  return error instanceof Errors.DATA_REFUSED ? error.data.path ?? '' : '';
}

export function dataModelProblemField(error: Error | null): string | undefined {
  const field = dataModelProblemPath(error).split('.').at(0) ?? '';

  return field === '' ? undefined : field;
}

export function dataModelEntryPath({ tableKey, entryKey }: DataModelTypes.DataModelEntryParams): string {
  return `entries/${tableKey}/${encodeURIComponent(entryKey)}`;
}

export function dataModelFieldsParam(fields: string[]): string {
  return new URLSearchParams({ fields: fields.join(',') }).toString();
}

export function dataModelArchiveFilter({ table, search }: Omit<DataModelTypes.DataModelSheetParams, 'fields'>): object | null {
  const archive = table.meta?.archive_field;
  const archived = dataModelArchiveValue(table, true);

  if (!archive) {
    return null;
  }

  return search.archived === true ? { [archive]: { _eq: archived } } : { _or: [{ [archive]: { _neq: archived } }, { [archive]: { _null: true } }] };
}

export function dataModelLabelKind(kind: DataModelTypes.DataModelKind): string {
  return match(kind)
    .with('text', () => m.data_model_kind_text())
    .with('long_text', () => m.data_model_kind_long_text())
    .with('integer', () => m.data_model_kind_integer())
    .with('decimal', () => m.data_model_kind_decimal())
    .with('boolean', () => m.data_model_kind_boolean())
    .with('date', () => m.data_model_kind_date())
    .with('datetime', () => m.data_model_kind_datetime())
    .with('select', () => m.data_model_kind_select())
    .with('multi_select', () => m.data_model_kind_multi_select())
    .with('relation', () => m.data_model_kind_relation())
    .with('other', () => m.data_model_kind_other())
    .exhaustive();
}

export function dataModelFieldEntryIsEmpty({ field, entry }: DataModelTypes.DataModelFieldEntry): boolean {
  return dataModelKind(field) !== 'boolean' && dataModelValueIsEmpty(entry[field.field]);
}
