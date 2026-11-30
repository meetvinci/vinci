import { z } from 'zod';

export const DATA_KEY = /^[a-z][a-z0-9_]{0,63}$/u;

const dataFieldBase = z.object({
  table_key: z.string(),
  field_key: z.string(),
  label: z.string(),
  required: z.boolean(),
  unique: z.boolean(),
  position: z.number(),
});

export const dataOption = z.object({
  value: z.string(),
  label: z.string(),
  color: z.string().optional(),
});

export const dataRelationSettings = z.object({
  label: z.string(),
  direction: z.enum(['incoming', 'outgoing']),
  target_table_key: z.string(),
  many: z.boolean(),
});

export const dataScalarKind = z.enum(['text', 'number', 'boolean', 'date', 'datetime', 'url']);

export const dataField = z.discriminatedUnion('kind', [
  dataFieldBase.extend({ kind: dataScalarKind }),
  dataFieldBase.extend({ kind: z.enum(['select', 'multi_select']), settings: z.object({ options: z.array(dataOption) }) }),
  dataFieldBase.extend({ kind: z.literal('relation'), settings: dataRelationSettings }),
]);

export const dataTable = z.object({
  table_key: z.string(),
  label: z.string(),
  plural_label: z.string(),
  icon: z.string().nullable(),
});

export const dataTables = z.array(dataTable);

export const dataFields = z.array(dataField);

export const dataRemoved = z.null();

export const dataTableDetail = dataTable.extend({ fields: z.array(dataField) });

export const dataEntry = z.object({
  id: z.number(),
  table_key: z.string(),
  name: z.string(),
  values: z.record(z.string(), z.json()),
  related: z.record(z.string(), z.union([z.number(), z.array(z.number()), z.null()])),
  deleted_at: z.string().nullable(),
});

export const dataEntryPage = z.object({
  data: z.array(dataEntry),
  page: z.number(),
  next_page: z.number().nullable(),
});

export const dataBatchResult = z.object({
  results: z.array(z.object({
    ref: z.string(),
    op: z.string(),
    id: z.number().optional(),
  })),
});

export const dataRelationPage = z.object({
  data: z.array(z.object({
    id: z.number(),
    from_entry_id: z.number(),
    to_entry_id: z.number(),
  })),
  next_page: z.number().nullable(),
});

export const dataRefusal = z.object({ message: z.string() });

export const dataChoices = z.union([z.string(), z.array(z.string())]);

export const dataEntryReads = z.object({
  results: z.array(z.union([
    z.object({ ref: z.string(), data: dataEntry }),
    z.object({ ref: z.string(), error: z.string() }),
  ])),
});

export const dataTableReads = z.object({
  results: z.array(z.union([
    z.object({ ref: z.string(), data: dataTableDetail }),
    z.object({ ref: z.string(), error: z.string() }),
  ])),
});

export const dataSheetSearch = z.object({
  archived: z.boolean().optional().catch(undefined),
  sort: z.string().regex(DATA_KEY).optional().catch(undefined),
  order: z.enum(['asc', 'desc']).optional().catch(undefined),
  query: z.string().max(255).optional().catch(undefined),
});

export type DataField = z.infer<typeof dataField>;

export type DataOption = z.infer<typeof dataOption>;

export type DataTable = z.infer<typeof dataTable>;

export type DataTableDetail = z.infer<typeof dataTableDetail>;

export type DataEntry = z.infer<typeof dataEntry>;

export type DataEntryPage = z.infer<typeof dataEntryPage>;

export type DataBatchResult = z.infer<typeof dataBatchResult>;

export type DataSheetSearch = z.infer<typeof dataSheetSearch>;
