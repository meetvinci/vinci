import { dataEntryKey } from '@repo/contracts/universal';
import { getLocale } from '@repo/i18n/runtime';
import { match, P } from 'ts-pattern';
import { dataModelKind } from './data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';

export function dataModelValueText({ field, value }: DataModelTypes.DataModelValueParams): string {
  return match({ type: field.type, value })
    .with({ type: 'timestamp', value: P.string }, ({ value: stamp }) => {
      const date = new Date(stamp);

      return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    })
    .with({ type: 'dateTime', value: P.string }, ({ value: stamp }) => stamp.slice(0, 16))
    .with({ value: P.union(P.string, P.number) }, ({ value: scalar }) => String(scalar))
    .otherwise(() => '');
}

export function dataModelValueParse({ field, text }: DataModelTypes.DataModelValueParseParams): DataModelTypes.DataModelValue | undefined {
  const trimmed = text.trim();
  const kind = dataModelKind(field);

  return match({
    kind,
    type: field.type,
    trimmed,
  })
    .with({ trimmed: '' }, () => null)
    .with({ kind: 'integer' }, () => {
      const amount = Number(trimmed);

      return match(trimmed)
        .when(() => !/^-?\d+$/u.test(trimmed), () => undefined)
        .when(() => Number.isSafeInteger(amount), () => amount)
        .otherwise(() => trimmed);
    })
    .with({ kind: 'decimal' }, () => {
      const amount = trimmed.replace(',', '.');

      return /^-?\d+(?:\.\d+)?$/u.test(amount) ? amount : undefined;
    })
    .with({ kind: 'date' }, () => (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed) && !Number.isNaN(new Date(`${trimmed}T00:00:00Z`).getTime()) ? trimmed : undefined))
    .with({ type: 'timestamp' }, () => {
      const date = new Date(trimmed);

      return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
    })
    .with({ type: 'dateTime' }, () => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/u.test(trimmed) ? trimmed : undefined))
    .with({ kind: P.union('text', 'long_text') }, () => text)
    .otherwise(() => trimmed);
}

export function dataModelValueFormat({ field, value }: DataModelTypes.DataModelValueParams): string {
  return match({
    kind: dataModelKind(field),
    type: field.type,
    value,
  })
    .with({ value: P.nullish }, () => '')
    .with({ kind: P.union('integer', 'decimal'), value: P.number }, ({ value: amount }) => new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 20 }).format(amount))
    .with({ kind: 'date', value: P.string }, ({ value: day }) => {
      const date = new Date(`${day}T00:00:00Z`);

      return Number.isNaN(date.getTime()) ? day : new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
    })
    .with({ kind: 'datetime', value: P.string }, ({ value: stamp }) => {
      const date = new Date(stamp);

      return Number.isNaN(date.getTime()) ? stamp : new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    })
    .with({ value: P.array(P.union(P.string, P.number)) }, ({ value: items }) => items.map(String).join(', '))
    .with({ value: P.union(P.string, P.number, P.boolean) }, ({ value: scalar }) => String(scalar))
    .otherwise(({ value: other }) => JSON.stringify(other));
}

export function dataModelValueDefaultParse({ kind, text }: DataModelTypes.DataModelDefaultParams): DataModelTypes.DataModelValue | undefined {
  const trimmed = text.trim();

  return match(kind)
    .when(() => trimmed === '', () => null)
    .with('boolean', () => trimmed === 'true')
    .with('integer', () => (/^-?\d+$/u.test(trimmed) ? Number(trimmed) : undefined))
    .with('decimal', () => {
      const amount = trimmed.replace(',', '.');

      return /^-?\d+(?:\.\d+)?$/u.test(amount) ? Number(amount) : undefined;
    })
    .with('date', () => (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed) ? trimmed : undefined))
    .otherwise(() => text);
}

export function dataModelValueDefaultText(value: DataModelTypes.DataModelValue | undefined): string {
  const key = value === true || value === false ? value : dataEntryKey.safeParse(value).data;

  return key === undefined ? '' : String(key);
}
