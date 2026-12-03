import { z } from 'zod';

export const DATA_TABLE_KEY = /^[a-z][a-z0-9_]{0,61}$/u;

export const DATA_FIELD_KEY = /^[a-z][a-z0-9_]{0,62}$/u;

export const dataFieldType = z.enum([
  'string',
  'text',
  'integer',
  'bigInteger',
  'decimal',
  'float',
  'boolean',
  'date',
  'dateTime',
  'timestamp',
  'time',
  'json',
  'uuid',
  'alias',
  'unknown',
]);

export const dataTableName = z.object({
  language: z.string(),
  singular: z.string().nullish(),
  plural: z.string().nullish(),
});

export const dataFieldName = z.object({
  language: z.string(),
  translation: z.string().nullish(),
});

export const dataChoice = z.object({
  text: z.string().nullish(),
  value: z.json(),
  color: z.string().nullish(),
});

export const dataTableMeta = z.object({
  icon: z.string().nullable(),
  color: z.string().nullable(),
  note: z.string().nullable(),
  translations: z.array(dataTableName).nullable(),
  display_template: z.string().nullable(),
  hidden: z.boolean(),
  sort_field: z.string().nullable(),
  archive_field: z.string().nullable(),
  archive_value: z.string().nullable(),
  unarchive_value: z.string().nullable(),
  sort: z.number().nullable(),
});

export const dataFieldSchema = z.object({
  data_type: z.string(),
  default_value: z.json(),
  max_length: z.number().nullable(),
  numeric_precision: z.number().nullable(),
  numeric_scale: z.number().nullable(),
  is_nullable: z.boolean(),
  is_unique: z.boolean(),
  is_indexed: z.boolean(),
  is_primary_key: z.boolean(),
  has_auto_increment: z.boolean(),
  foreign_key_table: z.string().nullable(),
  foreign_key_column: z.string().nullable(),
});

export const dataChoices = z.object({ choices: z.array(dataChoice) });

export const dataFieldMeta = z.object({
  id: z.number(),
  special: z.array(z.string()).nullable(),
  interface: z.string().nullable(),
  options: z.json(),
  readonly: z.boolean(),
  hidden: z.boolean(),
  sort: z.number().nullable(),
  note: z.string().nullable(),
  translations: z.array(dataFieldName).nullable(),
});

export const dataDeselectAction = z.enum(['nullify', 'delete']).catch('nullify');

export const dataOnDelete = z.enum(['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL', 'SET DEFAULT']);

export const dataFieldRelation = z.discriminatedUnion('type', [
  z.object({ type: z.literal('m2o'), table: z.string() }),
  z.object({
    type: z.literal('o2m'),
    table: z.string(),
    many_field: z.string(),
    one_deselect_action: dataDeselectAction,
  }),
  z.object({
    type: z.literal('m2m'),
    table: z.string(),
    junction: z.object({
      table: z.string(),
      many_field: z.string(),
      junction_field: z.string(),
    }),
    one_deselect_action: dataDeselectAction,
  }),
]);

export const dataField = z.object({
  table: z.string(),
  field: z.string(),
  type: dataFieldType,
  schema: dataFieldSchema.nullable(),
  meta: dataFieldMeta.nullable(),
  relation: dataFieldRelation.nullable(),
});

export const dataTable = z.object({
  table: z.string(),
  meta: dataTableMeta.nullable(),
  fields: z.array(dataField),
});

export const dataRelation = z.object({
  table: z.string(),
  field: z.string(),
  related_table: z.string().nullable(),
  schema: z.object({ on_delete: dataOnDelete.nullable().catch(null) }).nullable(),
  meta: z.object({
    one_table: z.string().nullable(),
    one_field: z.string().nullable(),
    junction_field: z.string().nullable(),
    one_deselect_action: dataDeselectAction,
  }).nullable(),
});

export const dataSchema = z.object({
  data: z.object({
    tables: z.array(dataTable),
    relations: z.array(dataRelation),
  }),
});

export const dataTableAnswer = z.object({ data: dataTable });

export const dataFieldAnswer = z.object({ data: dataField });

export const dataFieldsAnswer = z.object({ data: z.array(dataField) });

export const dataRelationAnswer = z.object({ data: dataRelation });

export const dataRelationsAnswer = z.object({ data: z.array(dataRelation) });

export const dataEntry = z.record(z.string(), z.json());

export const dataEntryKey = z.union([z.string(), z.number()]);

export const dataEntryKeys = z.array(dataEntryKey);

export const dataEntryText = z.string().min(1);

export const dataEntryAnswer = z.object({ data: dataEntry });

export const dataEntryPage = z.object({
  data: z.array(dataEntry),
  meta: z.object({ filter_count: z.number().optional() }).optional(),
});

export const dataRemoved = z.null();

export const dataRefusal = z.object({
  message: z.string(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
  fields: z.array(z.object({ table: z.string(), field: z.string() })).optional(),
});

export const dataSheetSearch = z.object({
  archived: z.boolean().optional().catch(undefined),
  sort: z.string().regex(DATA_FIELD_KEY).optional().catch(undefined),
  order: z.enum(['asc', 'desc']).optional().catch(undefined),
  query: z.string().max(1000).optional().catch(undefined),
});

export type DataFieldType = z.infer<typeof dataFieldType>;

export type DataChoice = z.infer<typeof dataChoice>;

export type DataTableName = z.infer<typeof dataTableName>;

export type DataFieldName = z.infer<typeof dataFieldName>;

export type DataTableMeta = z.infer<typeof dataTableMeta>;

export type DataFieldMeta = z.infer<typeof dataFieldMeta>;

export type DataField = z.infer<typeof dataField>;

export type DataTable = z.infer<typeof dataTable>;

export type DataRelation = z.infer<typeof dataRelation>;

export type DataOnDelete = z.infer<typeof dataOnDelete>;

export type DataDeselectAction = z.infer<typeof dataDeselectAction>;

export type DataFieldRelation = z.infer<typeof dataFieldRelation>;

export type DataEntry = z.infer<typeof dataEntry>;

export type DataEntryPage = z.infer<typeof dataEntryPage>;

export type DataSheetSearch = z.infer<typeof dataSheetSearch>;
