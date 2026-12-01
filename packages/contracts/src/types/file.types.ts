import { z } from 'zod';

export const FILE_NAME = /^[^/\\\p{Cc}]{1,255}$/u;

export const fileKind = z.enum(['pdf', 'document', 'slides', 'sheet', 'image', 'audio', 'video', 'email', 'web', 'text', 'data', 'archive', 'other']);

export const fileStatus = z.enum(['pending', 'ready', 'partial', 'failed', 'unsupported', 'encrypted', 'empty']);

export const fileCloseness = z.enum(['words', 'very_close', 'close', 'less_close']);

const filePassageId = z.union([z.string(), z.number()]).transform(String);

export const fileNote = z.object({
  code: z.string(),
  pages: z.array(z.number()).optional(),
});

export const fileSource = z.object({
  bot_id: z.string(),
  bot_name: z.string(),
  conversation_id: z.string(),
  conversation_title: z.string().nullish(),
});

export const fileCover = z.object({
  page: z.number(),
  width: z.number(),
  height: z.number(),
});

export const fileEntry = z.object({
  entry_id: z.number(),
  name: z.string(),
  table_label: z.string(),
});

export const fileItem = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: fileKind,
  mime_type: z.string(),
  size: z.number(),
  tags: z.array(z.string()),
  status: fileStatus,
  notes: z.array(fileNote),
  page_count: z.number().nullable(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  duration_ms: z.number().nullable(),
  source: fileSource.nullable(),
  trashed_at: z.string().nullable(),
  created_at: z.string(),
  entries: z.array(fileEntry),
  cover: fileCover.nullable(),
});

export const filePage = z.object({
  data: z.array(fileItem),
  next_page: z.number().nullable(),
});

export const fileSummary = z.object({
  total: z.number(),
  searchable: z.number(),
  reading: z.number(),
  unreadable: z.number(),
  trashed: z.number(),
  tags: z.array(z.object({ tag: z.string(), count: z.number() })),
});

export const fileLocation = z.object({
  page: z.number(),
  slide: z.number(),
  sheet: z.string(),
  row: z.number(),
  cells: z.array(z.tuple([z.string(), z.coerce.string()])),
  line_start: z.number(),
  line_end: z.number(),
  time_start_ms: z.number(),
  time_end_ms: z.number(),
  kind: z.string(),
  archive_entry: z.string(),
}).partial();

export const filePassage = z.object({
  id: filePassageId,
  ordinal: z.number(),
  text: z.string(),
  heading: z.string().nullable(),
  page: z.number().nullable(),
  location: fileLocation,
});

export const filePassagePage = z.object({
  data: z.array(filePassage),
  next_page: z.number().nullable(),
});

export const fileValueSource = z.object({
  id: filePassageId,
  entry_id: z.number(),
  entry_name: z.string(),
  table_key: z.string(),
  field_key: z.string(),
  field_label: z.string(),
  value: z.json(),
  value_label: z.string(),
  file_id: z.uuid(),
  passage_id: filePassageId.nullable(),
  page: z.number().nullable(),
  quote: z.string(),
  bot_name: z.string().nullable(),
  created_at: z.string(),
});

export const fileDetail = fileItem.extend({
  entries: z.array(fileEntry.extend({ table_key: z.string(), icon: z.string().nullable() })),
  value_sources: z.array(fileValueSource),
  similar: z.array(fileItem),
});

export const fileEntryFiles = z.object({
  files: z.array(fileItem),
  value_sources: z.array(fileValueSource),
});

export const fileMark = z.object({
  page: z.number(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
});

export const fileHit = filePassage.extend({
  closeness: fileCloseness,
  score: z.number(),
  ranges: z.array(z.tuple([z.number(), z.number()])),
  marks: z.array(fileMark),
  context: z.array(filePassage),
  value_source: fileValueSource.nullable(),
});

export const fileSearchResult = z.object({
  files: z.array(z.object({
    file: fileItem,
    name_match: z.boolean(),
    hits: z.array(fileHit),
  })),
  searched: z.number(),
  reading: z.number(),
  unreadable: z.number(),
  total: z.number(),
});

export const fileTicket = z.object({
  upload_url: z.string(),
  upload_token: z.string(),
});

export const fileReceipt = z.json();

export const fileGroup = z.enum(['kind', 'month', 'tag']);

export const fileLayout = z.enum(['list', 'wall']);

export const fileCoverage = z.enum(['reading', 'unreadable']);

export const fileLibrarySearch = z.object({ group: fileGroup.optional().catch(undefined) });

const fileSearchText = z.union([z.string(), z.number(), z.boolean()]).transform(String);

export const fileResultsSearch = z.object({
  q: fileSearchText.pipe(z.string().trim().min(1).max(1000)).optional().catch(undefined),
  tag: fileSearchText.pipe(z.string().trim().min(1).max(50)).optional().catch(undefined),
  kind: fileKind.optional().catch(undefined),
  added_after: z.iso.date().optional().catch(undefined),
  added_before: z.iso.date().optional().catch(undefined),
  status: fileCoverage.optional().catch(undefined),
  layout: fileLayout.optional().catch(undefined),
});

export const fileViewerSearch = z.object({ passage: filePassageId.optional().catch(undefined) });

export const fileSelectionSearch = z.object({ files: z.array(z.uuid()).max(200).optional().catch(undefined) });

export const fileRecentsStored = z.string().transform((text, context) => {
  try {
    return JSON.parse(text);
  } catch {
    context.addIssue({ code: 'custom', message: 'recents_invalid' });
    return z.NEVER;
  }
}).pipe(z.array(z.string()));

export type FileKind = z.infer<typeof fileKind>;

export type FileStatus = z.infer<typeof fileStatus>;

export type FileCloseness = z.infer<typeof fileCloseness>;

export type FileNote = z.infer<typeof fileNote>;

export type FileItem = z.infer<typeof fileItem>;

export type FilePage = z.infer<typeof filePage>;

export type FileSummary = z.infer<typeof fileSummary>;

export type FilePassage = z.infer<typeof filePassage>;

export type FileValueSource = z.infer<typeof fileValueSource>;

export type FileDetail = z.infer<typeof fileDetail>;

export type FileEntryFiles = z.infer<typeof fileEntryFiles>;

export type FileMark = z.infer<typeof fileMark>;

export type FileHit = z.infer<typeof fileHit>;

export type FileSearchResult = z.infer<typeof fileSearchResult>;

export type FileTicket = z.infer<typeof fileTicket>;

export type FileGroup = z.infer<typeof fileGroup>;

export type FileLayout = z.infer<typeof fileLayout>;

export type FileCoverage = z.infer<typeof fileCoverage>;

export type FileResultsSearch = z.infer<typeof fileResultsSearch>;
