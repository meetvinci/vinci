import { getLocale } from '@repo/i18n/runtime';
import { dataModelValueDefaultParse, dataModelValueDefaultText } from './data-model-value.utils';
import { DATA_MODEL } from './data-model.constants';
import { dataModelChoices, dataModelFieldName, dataModelFieldRenamed, dataModelIsRelation, dataModelKey } from './data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataField } from '@repo/contracts/universal';

export function dataModelFieldDraft(field: DataField | undefined): DataModelTypes.DataModelFieldDraft {
  const schema = field?.schema;

  return {
    name: field ? dataModelFieldName(field) : '',
    note: field?.meta?.note ?? '',
    column: {
      isRequired: schema?.is_nullable === false,
      isUnique: schema?.is_unique === true,
      defaultText: dataModelValueDefaultText(schema?.default_value),
      maxLength: schema?.max_length ?? DATA_MODEL.textMax,
    },
    isHidden: field?.meta?.hidden === true,
    isReadOnly: field?.meta?.readonly === true,
    choices: field ? dataModelChoices(field) : [],
  };
}

export function dataModelFieldHasColumn(field: DataField | undefined, kind: DataModelTypes.DataModelKind): boolean {
  return !dataModelIsRelation(kind) && kind !== 'other' && (!field || (field.schema !== null && !field.schema.is_primary_key));
}

export function dataModelFieldBody({ table, kind, draft }: DataModelTypes.DataModelFieldBodyParams): DataModelTypes.DataModelFieldBody {
  const { type, interface: shown } = dataModelIsRelation(kind) || kind === 'other' ? DATA_MODEL.fieldKinds.text : DATA_MODEL.fieldKinds[kind];
  const value = dataModelValueDefaultParse({ kind, text: draft.column.defaultText });
  const isChoice = kind === 'select' || kind === 'multi_select';

  return {
    field: dataModelKey({
      label: draft.name,
      taken: table.fields.map((item) => item.field),
      fallback: 'field',
      max: DATA_MODEL.fieldKeyMax,
    }),
    type,
    schema: {
      is_nullable: !draft.column.isRequired,
      is_unique: draft.column.isUnique ? true : undefined,
      default_value: value === null ? undefined : value,
      max_length: type === 'string' ? draft.column.maxLength : undefined,
    },
    meta: {
      interface: shown,
      options: isChoice ? { choices: draft.choices } : undefined,
      note: draft.note.trim() === '' ? null : draft.note.trim(),
      translations: [{ language: getLocale(), translation: draft.name.trim() }],
      hidden: draft.isHidden,
      readonly: draft.isReadOnly,
    },
  };
}

export function dataModelFieldChanges({ field, kind, draft, initial }: DataModelTypes.DataModelFieldChangesParams) {
  const { column } = draft;
  const note = draft.note.trim();
  const noteValue = note === '' ? null : note;
  const isChoice = kind === 'select' || kind === 'multi_select';
  const hasColumn = dataModelFieldHasColumn(field, kind);

  const schema: DataModelTypes.DataModelColumnInput = {
    is_nullable: column.isRequired === initial.column.isRequired ? undefined : !column.isRequired,
    is_unique: column.isUnique === initial.column.isUnique ? undefined : column.isUnique,
    default_value: column.defaultText === initial.column.defaultText ? undefined : dataModelValueDefaultParse({ kind, text: column.defaultText }) ?? null,
    max_length: field.type === 'string' && column.maxLength !== initial.column.maxLength ? column.maxLength : undefined,
  };

  const meta: DataModelTypes.DataModelFieldMetaInput = {
    translations: draft.name.trim() === initial.name ? undefined : dataModelFieldRenamed({
      translations: field.meta?.translations ?? null,
      name: draft.name.trim(),
    }),
    note: note === initial.note ? undefined : noteValue,
    hidden: draft.isHidden === initial.isHidden ? undefined : draft.isHidden,
    readonly: draft.isReadOnly === initial.isReadOnly ? undefined : draft.isReadOnly,
    options: isChoice && JSON.stringify(draft.choices) !== JSON.stringify(initial.choices) ? { choices: draft.choices } : undefined,
  };

  return {
    schema: hasColumn && Object.values(schema).some((value) => value !== undefined) ? schema : undefined,
    meta: Object.values(meta).some((value) => value !== undefined) ? meta : undefined,
  };
}
