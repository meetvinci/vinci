import type { DATA_MODEL } from '@/services/data-model/data-model.constants';
import type * as UniversalTypes from '@repo/contracts/universal';
import type { QueryKey } from '@tanstack/react-query';

export type DataModelNewKind = typeof DATA_MODEL.kinds[number];

export type DataModelKind = DataModelNewKind | 'relation' | 'other';

export type DataModelPrimaryKey = typeof DATA_MODEL.primaryKeys[number];

export type DataModelOptionalField = typeof DATA_MODEL.optionalFields[number];

export type DataModelValue = UniversalTypes.DataEntry[string];

export type DataModelEntryData = Record<string, DataModelValue>;

export interface DataModelTableParams {
  tableKey: string;
}

export interface DataModelFieldParams extends DataModelTableParams {
  fieldKey: string;
}

export interface DataModelEntryParams extends DataModelTableParams {
  entryKey: string;
}

export interface DataModelSheetParams {
  table: UniversalTypes.DataTable;
  search: UniversalTypes.DataSheetSearch;
  fields: string[];
}

export interface DataModelChoice {
  text: string;
  value: string;
  color: string | null;
}

export interface DataModelColumnInput {
  is_nullable?: boolean | undefined;
  default_value?: DataModelValue | undefined;
  max_length?: number | undefined;
  is_unique?: boolean | undefined;
}

export interface DataModelFieldMetaInput {
  interface?: string;
  options?: { choices: DataModelChoice[] } | undefined;
  note?: string | null | undefined;
  translations?: UniversalTypes.DataFieldName[] | undefined;
  hidden?: boolean | undefined;
  readonly?: boolean | undefined;
}

export interface DataModelFieldBody {
  field: string;
  type: UniversalTypes.DataFieldType;
  schema?: DataModelColumnInput;
  meta?: DataModelFieldMetaInput;
}

export interface DataModelTableMetaInput {
  icon?: string;
  note?: string | null;
  translations?: UniversalTypes.DataTableName[];
}

export interface DataModelTableCreate {
  table: string;
  primary_key: { field: string; type: DataModelPrimaryKey };
  meta: DataModelTableMetaInput;
  fields: DataModelFieldBody[];
  optional_fields: Partial<Record<DataModelOptionalField, string>>;
}

export interface DataModelTableUpdate extends DataModelTableParams {
  meta: DataModelTableMetaInput;
}

export interface DataModelFieldCreate extends DataModelTableParams {
  body: DataModelFieldBody;
}

export interface DataModelFieldUpdate extends DataModelFieldParams {
  schema?: DataModelColumnInput;
  meta?: DataModelFieldMetaInput;
}

export interface DataModelFieldsReorder extends DataModelTableParams {
  fieldKeys: string[];
}

export interface DataModelEntryCreate extends DataModelTableParams {
  fields: string[];
  data: DataModelEntryData;
}

export interface DataModelEntryUpdate extends DataModelEntryParams {
  fields: string[];
  data: DataModelEntryData;
}

export interface DataModelEntryChange extends DataModelEntryParams {
  change: (entry: UniversalTypes.DataEntry) => UniversalTypes.DataEntry;
}

export interface DataModelEntryAddition {
  queryKey: QueryKey;
  entry: UniversalTypes.DataEntry;
}

export interface DataModelEntryEdit {
  table: UniversalTypes.DataTable;
  entry: UniversalTypes.DataEntry;
  data: DataModelEntryData;
}

export interface DataModelEntryFailure {
  entryKey: string;
  column: string;
  data: DataModelEntryData;
  error: Error;
}

export interface DataModelEntryRow {
  table: UniversalTypes.DataTable;
  entry: UniversalTypes.DataEntry;
}

export interface DataModelFieldEntry {
  field: UniversalTypes.DataField;
  entry: UniversalTypes.DataEntry;
}

export interface DataModelCellRef {
  entryKey: string;
  column: string;
}

export type DataModelCellStep = 'down' | 'next' | 'previous';

export interface DataModelCellEditing {
  seed?: string;
}

export interface DataModelKeyParams {
  label: string;
  taken: string[];
  fallback: string;
  max: number;
}

export interface DataModelValueParams {
  field: UniversalTypes.DataField;
  value: DataModelValue | undefined;
}

export interface DataModelValueParseParams {
  field: UniversalTypes.DataField;
  text: string;
}

export interface DataModelSwapParams<T> {
  items: T[];
  index: number;
  other: number;
}

export interface DataModelChoiceAdd {
  choices: DataModelChoice[];
  text: string;
}

export interface DataModelEntryDraftParams {
  table: UniversalTypes.DataTable;
  listKey: QueryKey;
  fields: string[];
  onCreated: (entryKey: string, step?: DataModelCellStep) => void;
}

export interface DataModelTableNameParams {
  table: UniversalTypes.DataTable;
  isPlural: boolean;
}

export interface DataModelTableRename {
  translations: UniversalTypes.DataTableName[] | null;
  singular: string;
  plural: string;
}

export interface DataModelFieldRename {
  translations: UniversalTypes.DataFieldName[] | null;
  name: string;
}

export interface DataModelTableFormInput {
  singular: string;
  plural: string;
  icon: string;
  note: string;
}

export interface DataModelTableOptions {
  primaryKey: DataModelPrimaryKey;
  optional: DataModelOptionalField[];
}

export interface DataModelFieldColumn {
  isRequired: boolean;
  isUnique: boolean;
  defaultText: string;
  maxLength: number;
}

export interface DataModelDefaultParams {
  kind: DataModelKind;
  text: string;
}

export interface DataModelFieldDraft {
  name: string;
  note: string;
  column: DataModelFieldColumn;
  isHidden: boolean;
  isReadOnly: boolean;
  choices: DataModelChoice[];
}

export interface DataModelFieldBodyParams {
  table: UniversalTypes.DataTable;
  kind: DataModelKind;
  draft: DataModelFieldDraft;
}

export interface DataModelFieldChangesParams {
  field: UniversalTypes.DataField;
  kind: DataModelKind;
  draft: DataModelFieldDraft;
  initial: DataModelFieldDraft;
}
