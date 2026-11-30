import type * as UniversalTypes from '@repo/contracts/universal';
import type { QueryKey } from '@tanstack/react-query';
import type { z } from 'zod';

export interface DataModelRequest<T extends z.ZodType> {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: object;
  schema: T;
  signal?: AbortSignal;
}

export interface DataModelTableParams {
  tableKey: string;
}

export interface DataModelFieldParams extends DataModelTableParams {
  fieldKey: string;
}

export interface DataModelReorderParams extends DataModelTableParams {
  fieldKeys: string[];
}

export interface DataModelEntryParams {
  entryId: number;
}

export interface DataModelEntriesParams extends DataModelTableParams {
  state?: 'active' | 'archived' | 'all';
  name?: string;
  sort?: string;
  order?: 'asc' | 'desc';
}

export type DataModelTableInput = Partial<Omit<UniversalTypes.DataTable, 'table_key'>>;

export interface DataModelTableCreate extends DataModelTableInput, Pick<UniversalTypes.DataTable, 'table_key'> {}

export type DataModelRelationField = Extract<UniversalTypes.DataField, { kind: 'relation' }>;

export type DataModelChoiceField = Extract<UniversalTypes.DataField, { kind: 'select' | 'multi_select' }>;

export type DataModelKind = UniversalTypes.DataField['kind'];

export type DataModelValue = UniversalTypes.DataEntry['values'][string];

export type DataModelLinks = UniversalTypes.DataEntry['related'][string];

export interface DataModelFieldInput extends Partial<Pick<UniversalTypes.DataField, 'label' | 'required' | 'unique'>> {
  settings?: DataModelRelationField['settings'] | DataModelChoiceField['settings'];
}

export interface DataModelFieldUpdate extends DataModelFieldParams, Partial<Pick<UniversalTypes.DataField, 'label' | 'required' | 'unique'>> {
  options?: Omit<DataModelListMerge<UniversalTypes.DataOption>, 'current'>;
}

export interface DataModelFieldCreate extends DataModelFieldInput, Pick<UniversalTypes.DataField, 'field_key' | 'kind'> {}

export type DataModelEntryInput = Partial<Pick<UniversalTypes.DataEntry, 'name' | 'values' | 'related'>>;

export interface DataModelBatchOperation {
  op: string;
  ref: string;
  args: object;
}

export interface DataModelBatchParams {
  idempotencyKey: string;
  operations: DataModelBatchOperation[];
}

export interface DataModelEntryWaiter {
  resolve: (entry: UniversalTypes.DataEntry) => void;
  reject: (error: Error) => void;
}

export interface DataModelEntryMove {
  entryId: number;
  fieldKey: string;
}

export interface DataModelEntryCommit {
  patch: DataModelEntryInput;
  moves?: DataModelEntryMove[];
}

export interface DataModelEntryEdit extends DataModelEntryCommit {
  entry: UniversalTypes.DataEntry;
  fields: UniversalTypes.DataField[];
  idempotencyKey: string;
}

export interface DataModelEntryDraft extends Required<DataModelEntryInput> {
  moves: DataModelEntryMove[];
}

export interface DataModelEntryLink {
  entry: UniversalTypes.DataEntry;
  field: DataModelRelationField;
}

export interface DataModelEntryNew {
  table: UniversalTypes.DataTableDetail;
  draft: DataModelEntryDraft;
  link?: DataModelEntryLink;
  idempotencyKey: string;
}

export interface DataModelEntryFailure {
  entry: UniversalTypes.DataEntry
  id: number;
  keys: string[];
  commit: DataModelEntryCommit;
  error: Error;
}

export interface DataModelEntryAttemptParams {
  mutationId: number;
}

export interface DataModelEntryAttempt {
  entry: UniversalTypes.DataEntry
  id: number;
  idempotencyKey: string;
  status: 'idle' | 'pending' | 'success' | 'error';
  error: Error | null;
  commit: DataModelEntryCommit;
}

export type DataModelEntryStatus = 'idle' | 'saving' | 'saved' | 'failed';

export type DataModelRecordView = 'panel' | 'page';

export interface DataModelRecordTarget extends DataModelTableParams, DataModelEntryParams {
  view: DataModelRecordView;
  replace?: boolean;
}

export interface DataModelTextDraftParams {
  initial: string;
  onCommit: (text: string) => boolean;
}

export interface DataModelSheetParams extends DataModelTableParams {
  search: UniversalTypes.DataSheetSearch;
}

export interface DataModelFieldEntry {
  entry: UniversalTypes.DataEntry;
  field: UniversalTypes.DataField;
}

export interface DataModelEntryChange {
  tableKey: string;
  entryId: number;
  change: (entry: UniversalTypes.DataEntry) => UniversalTypes.DataEntry;
}

export interface DataModelEntryAddition {
  queryKey: QueryKey;
  entry: UniversalTypes.DataEntry;
}

export interface DataModelEntryRemoval {
  tableKey: string;
  entryId: number;
}

export interface DataModelEntryPatch {
  entry: UniversalTypes.DataEntry;
  patch: DataModelEntryInput;
}

export interface DataModelCellRef {
  entryId: number;
  column: string;
}

export type DataModelCellStep = 'down' | 'next' | 'previous';

export interface DataModelProblemParams {
  error: Error | null;
  failed: string;
}

export interface DataModelKeyParams {
  label: string;
  taken: string[];
  fallback: string;
}

export interface DataModelValueTextParams {
  kind: DataModelKind;
  value: DataModelValue | undefined;
}

export interface DataModelValueParseParams {
  kind: DataModelKind;
  text: string;
}

export interface DataModelReverseParams {
  field: DataModelRelationField;
  target: UniversalTypes.DataTableDetail | undefined;
}

export interface DataModelMissingParams {
  fields: UniversalTypes.DataField[];
  draft: DataModelEntryDraft;
}

export interface DataModelRelationDraft {
  targetKey: string;
  label: string;
  reverseLabel: string;
  many: boolean;
  reverseMany: boolean;
  required: boolean;
}

export interface DataModelRelationCreate extends DataModelRelationDraft {
  table: UniversalTypes.DataTableDetail;
  target: UniversalTypes.DataTableDetail;
  tables: UniversalTypes.DataTableDetail[];
}

export interface DataModelFieldRemoval extends DataModelFieldParams {
  pair: DataModelFieldParams | null;
  idempotencyKey: string;
}

export interface DataModelTableRemoval extends DataModelTableParams {
  fields: DataModelFieldParams[];
  idempotencyKey: string;
}

export interface DataModelCellEditing {
  seed?: string;
}

export interface DataModelEntryDraftParams {
  table: UniversalTypes.DataTableDetail;
  listKey?: QueryKey;
  link?: DataModelEntryLink;
  onCreated: (entry: UniversalTypes.DataEntry, step?: DataModelCellStep) => void;
}

export interface DataModelSwapParams<T> {
  items: T[];
  index: number;
  other: number;
}

export interface DataModelLinkParams extends DataModelEntryParams {
  field: DataModelRelationField
  linkedIds: number[]
  page?: number
}

export interface DataModelRetryParams {
  current: UniversalTypes.DataEntry
  failure: DataModelEntryFailure
}

export interface DataModelListMerge<T> {
  before: T[]
  after: T[]
  current: T[]
}

export interface DataModelOptionAdd {
  options: UniversalTypes.DataOption[]
  label: string
}

export interface DataModelEntryPrune {
  dismissed: number[]
}

export interface DataModelEntriesRefresh {
  tableKeys?: string[]
  busyTables: string[]
  busyIds: number[]
}

export interface DataModelFrozen<T> {
  signature: string
  variables: T
}
