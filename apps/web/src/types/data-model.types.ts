import type { DATA_MODEL } from '@/services/data-model/data-model.constants';
import type * as UniversalTypes from '@repo/contracts/universal';
import type { QueryKey } from '@tanstack/react-query';

export type DataModelNewKind = typeof DATA_MODEL.kinds[number];

export type DataModelRelationKind = typeof DATA_MODEL.relationKinds[number];

export type DataModelKind = DataModelNewKind | DataModelRelationKind | 'other';

export type DataModelOnDelete = typeof DATA_MODEL.onDelete[number];

export type DataModelEntryView = 'panel' | 'page';

export type DataModelPrimaryKey = typeof DATA_MODEL.primaryKeys[number];

export type DataModelOptionalField = typeof DATA_MODEL.optionalFields[number];

export type DataModelValue = UniversalTypes.DataEntry[string];

export type DataModelEntryData = Record<string, DataModelValue>;

export type DataModelCommit = (data: DataModelEntryData, shown?: DataModelEntryData) => void;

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
  display_template?: string | null;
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
  shown?: DataModelEntryData | undefined;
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

export interface DataModelSchemaTable {
  table: UniversalTypes.DataTable;
  tables: UniversalTypes.DataTable[];
}

export interface DataModelSchemaField {
  field: UniversalTypes.DataField;
  tables: UniversalTypes.DataTable[];
}

export interface DataModelTitleParams extends DataModelSchemaTable {
  entry: UniversalTypes.DataEntry;
}

export interface DataModelPathParams extends DataModelSchemaTable {
  path: string;
  depth: number;
}

export interface DataModelPathTextParams extends DataModelTitleParams {
  path: string;
}

export interface DataModelReadParams extends DataModelSchemaTable {
  fields: UniversalTypes.DataField[];
}

export interface DataModelLinkedParams extends DataModelSchemaField {
  value: DataModelValue | undefined;
}

export interface DataModelLinked {
  key: string;
  removeKey: DataModelValue;
  entry: UniversalTypes.DataEntry;
}

export interface DataModelRelationTarget {
  table: UniversalTypes.DataTable;
  kind: DataModelRelationKind;
  linkField: string | null;
  junctionKey: string | null;
}

export interface DataModelLinkChange {
  target: DataModelRelationTarget;
  field: UniversalTypes.DataField;
  linked: DataModelLinked[];
}

export interface DataModelLinkAdd extends DataModelLinkChange {
  entry: UniversalTypes.DataEntry;
}

export interface DataModelLinkRemove extends DataModelLinkChange {
  item: DataModelLinked;
}

export interface DataModelLinkCreate {
  target: DataModelRelationTarget;
  field: UniversalTypes.DataField;
  data: DataModelEntryData;
}

export interface DataModelEntryWrite {
  data: DataModelEntryData;
  shown?: DataModelEntryData | undefined;
}

export interface DataModelEntryQueryParams extends DataModelEntryParams {
  fields: string[];
}

export interface DataModelPickerQueryParams extends DataModelTableParams {
  fields: string[];
  query: string;
}

export interface DataModelEntryTarget extends DataModelEntryParams {
  view: DataModelEntryView;
}

export interface DataModelRelationCreate {
  kind: 'm2o' | 'o2m' | 'm2m';
  table: string;
  field: string;
  related_table: string;
  reverse_field?: string | undefined;
  related_field?: string | undefined;
  schema?: { is_nullable: boolean } | undefined;
  meta: DataModelFieldMetaInput;
}

export interface DataModelRelationDraft {
  kind: DataModelRelationKind;
  target: string;
  name: string;
  hasReverse: boolean;
  reverseName: string;
  isRequired: boolean;
}

export interface DataModelRelationBodyParams {
  table: UniversalTypes.DataTable;
  tables: UniversalTypes.DataTable[];
  draft: DataModelRelationDraft;
}

export interface DataModelRelationUpdate extends DataModelFieldParams {
  schema?: { on_delete: DataModelOnDelete } | undefined;
  meta?: { one_field?: string | null; one_deselect_action?: UniversalTypes.DataDeselectAction } | undefined;
}

export interface DataModelRelationSettings {
  hasReverse: boolean;
  reverseName: string;
  onDelete: DataModelOnDelete | null;
  deselect: UniversalTypes.DataDeselectAction | null;
}

export interface DataModelRelationInfo extends DataModelRelationTarget {
  reverseKey: string | null;
  patch: DataModelFieldParams | null;
  settings: DataModelRelationSettings;
}

export interface DataModelRelationInfoParams extends DataModelSchemaField {
  relations: UniversalTypes.DataRelation[];
}

export interface DataModelRelationChangesParams {
  info: DataModelRelationInfo;
  draft: DataModelRelationSettings;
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
