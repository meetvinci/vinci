import { fileItem, fileTicket } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { m } from '@repo/i18n/client';
import { getLocale } from '@repo/i18n/runtime';
import { match, P } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelRequest } from '@/services/data-model/data-model.utils';
import { teamXsrfHeaders } from '@/services/team/team.utils';
import { FILES } from './files.constants';
import type * as FilesTypes from '@/types/files.types';
import type * as UniversalTypes from '@repo/contracts/universal';

export function filesPageUrl({ fileId, page }: FilesTypes.FilesPageParams): string {
  return `${DATA_MODEL.path}${FILES.path}/${fileId}/pages/${String(page)}`;
}

export function filesContentUrl({ fileId, isInline }: FilesTypes.FilesContentParams): string {
  return `${DATA_MODEL.path}${FILES.path}/${fileId}/content${isInline ? '?inline=1' : ''}`;
}

export function filesUploadRefusal(file: File): string | null {
  return match(file.size)
    .with(0, () => m.files_upload_empty())
    .with(P.number.gt(FILES.uploadMaxBytes), () => m.files_upload_too_large({ size: filesSize(FILES.uploadMaxBytes) }))
    .otherwise(() => null);
}

export async function filesUploadRun({ file, onProgress }: Omit<FilesTypes.FilesUploadSend, 'ticket' | 'id'>): Promise<UniversalTypes.FileItem> {
  const refusal = filesUploadRefusal(file);

  if (refusal !== null) {
    throw new Errors.DATA_REFUSED({
      status: 413,
      reason: refusal,
      internal: `An upload of ${String(file.size)} bytes`,
    });
  }

  const ticket = await dataModelRequest({
    method: 'POST',
    path: FILES.path,
    body: { filename: file.name, size: file.size, tags: [] },
    schema: fileTicket,
  });

  return filesUploadSend({
    ticket,
    file,
    onProgress,
  });
}

function filesUploadSend({ ticket, file, onProgress }: Omit<FilesTypes.FilesUploadSend, 'id'>): Promise<UniversalTypes.FileItem> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', `${DATA_MODEL.path}${FILES.path}/upload-content`);
    request.responseType = 'json';

    for (const [name, value] of Object.entries({
      'accept': 'application/json',
      'content-type': 'application/octet-stream',
      'authorization': `Bearer ${ticket.upload_token}`,
      ...teamXsrfHeaders(),
    })) {
      request.setRequestHeader(name, value);
    }

    request.upload.addEventListener('progress', (event) => onProgress(event.lengthComputable ? event.loaded / event.total : 0));
    request.addEventListener('error', () => reject(new Errors.SERVER_UNREACHABLE({ internal: 'The hub did not take an upload' })));

    request.addEventListener('load', () => {
      const saved = fileItem.safeParse(request.response);

      if (saved.success) {
        resolve(saved.data);
        return;
      }

      const internal = `The data API answered ${String(request.status)} to an upload`;

      reject(match(request.status)
        .with(401, () => new Errors.UNAUTHORIZED({ internal }))
        .with(P.union(403, 404, 411, 413, 422), (status) => new Errors.DATA_REFUSED({
          status,
          reason: null,
          internal,
        }))
        .otherwise(() => new Errors.SERVER_UNREACHABLE({ internal })));
    });

    request.send(file);
  });
}

export function filesSave({ name, url }: FilesTypes.FilesDownload): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
}

export function filesStem(name: string): string {
  const dot = name.lastIndexOf('.');

  return dot > 0 ? name.slice(0, dot) : name;
}

function filesSize(bytes: number): string {
  const [value, unit] = match(bytes)
    .with(P.number.gte(1024 * 1024), (size) => [size / 1024 / 1024, 'megabyte'] as const)
    .otherwise((size) => [Math.max(1, size / 1024), 'kilobyte'] as const);

  return new Intl.NumberFormat(getLocale(), {
    style: 'unit',
    unit,
    maximumFractionDigits: unit === 'megabyte' && value < 100 ? 1 : 0,
  }).format(value);
}

export function filesDay(stamp: string): string {
  const date = new Date(stamp);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat(getLocale(), {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  }).format(date);
}

export function filesClock(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const filesPair = (value: number) => String(value).padStart(2, '0');
  const rest = `${filesPair(Math.floor(seconds / 60) % 60)}:${filesPair(seconds % 60)}`;

  return hours > 0 ? `${String(hours)}:${rest}` : rest;
}

function filesDuration(milliseconds: number): string {
  const [value, unit] = match(milliseconds)
    .with(P.number.lt(60_000), (duration) => [duration / 1000, 'second'] as const)
    .otherwise((duration) => [duration / 60_000, 'minute'] as const);

  return new Intl.NumberFormat(getLocale(), {
    style: 'unit',
    unit,
    maximumFractionDigits: 0,
  }).format(value);
}

function filesLength(file: UniversalTypes.FileItem): string | null {
  return match(file)
    .with({ kind: P.union('audio', 'video'), duration_ms: P.number }, ({ duration_ms: duration }) => filesDuration(duration))
    .with({ kind: 'slides', page_count: P.number.gt(0) }, ({ page_count: count }) => m.files_slides({ count }))
    .with({ kind: P.union('pdf', 'document'), page_count: P.number.gt(0) }, ({ page_count: count }) => m.files_pages({ count }))
    .otherwise(() => null);
}

export function filesFacts(file: UniversalTypes.FileItem): string {
  return [filesLabelKind(file.kind), filesLength(file), filesSize(file.size)].filter((part) => part !== null).join(' · ');
}

function filesLabelKind(kind: UniversalTypes.FileKind): string {
  return match(kind)
    .with('pdf', () => m.files_kind_pdf())
    .with('document', () => m.files_kind_document())
    .with('slides', () => m.files_kind_slides())
    .with('sheet', () => m.files_kind_sheet())
    .with('image', () => m.files_kind_image())
    .with('audio', () => m.files_kind_audio())
    .with('video', () => m.files_kind_video())
    .with('email', () => m.files_kind_email())
    .with('web', () => m.files_kind_web())
    .with('text', () => m.files_kind_text())
    .with('data', () => m.files_kind_data())
    .with('archive', () => m.files_kind_archive())
    .with('other', () => m.files_kind_other())
    .exhaustive();
}

export function filesLabelKinds(kind: UniversalTypes.FileKind): string {
  return match(kind)
    .with('pdf', () => m.files_kinds_pdf())
    .with('document', () => m.files_kinds_document())
    .with('slides', () => m.files_kinds_slides())
    .with('sheet', () => m.files_kinds_sheet())
    .with('image', () => m.files_kinds_image())
    .with('audio', () => m.files_kinds_audio())
    .with('video', () => m.files_kinds_video())
    .with('email', () => m.files_kinds_email())
    .with('web', () => m.files_kinds_web())
    .with('text', () => m.files_kinds_text())
    .with('data', () => m.files_kinds_data())
    .with('archive', () => m.files_kinds_archive())
    .with('other', () => m.files_kinds_other())
    .exhaustive();
}

export function filesPlace({ file, passage }: FilesTypes.FilesPlaceParams): string {
  const { location, page } = passage;

  return match({ kind: file.kind, location })
    .with({ kind: P.union('audio', 'video'), location: { time_start_ms: P.number } }, ({ location: at }) => filesClock(at.time_start_ms))
    .with({ kind: 'sheet', location: { sheet: P.string, row: P.number } }, ({ location: at }) => m.files_place_sheet_row({ sheet: at.sheet, row: at.row }))
    .with({ kind: 'sheet', location: { row: P.number } }, ({ location: at }) => m.files_place_row({ row: at.row }))
    .with({ kind: 'sheet', location: { sheet: P.string } }, ({ location: at }) => at.sheet)
    .with({ kind: 'slides' }, ({ location: at }) => m.files_place_slide({ slide: at.slide ?? page ?? 1 }))
    .with({ kind: 'image', location: { kind: 'caption' } }, () => m.files_place_caption())
    .with({ kind: 'image' }, () => m.files_place_image())
    .with({ kind: 'email' }, () => m.files_kind_email())
    .with({ kind: 'web' }, () => m.files_kind_web())
    .with({ location: { archive_entry: P.string } }, ({ location: at }) => at.archive_entry)
    .with({ kind: P.union('data', 'text'), location: { line_start: P.number } }, ({ location: at }) => m.files_place_line({ line: at.line_start }))
    .otherwise(() => (page === null ? filesLabelKind(file.kind) : m.files_place_page({ page })));
}

function filesNote({ code, pages }: UniversalTypes.FileNote): string | null {
  return match(code)
    .with('encrypted', () => m.files_note_encrypted())
    .with('too_many_pages', () => m.files_note_too_many_pages())
    .with('too_large', () => m.files_note_too_large())
    .with('time_limit', () => m.files_note_time_limit())
    .with('damaged', () => m.files_note_damaged())
    .with('ocr_failed', () => m.files_note_ocr_failed())
    .with('pages_unreadable', () => (pages && pages.length > 0 ? m.files_note_pages({ count: pages.length, pages: pages.slice(0, 8).join(', ') }) : m.files_note_pages_some()))
    .with('attachments_skipped', () => m.files_note_attachments())
    .with('text_limit', () => m.files_note_text_limit())
    .with('archive_skipped', () => m.files_note_archive())
    .with('first_frame_only', () => m.files_note_first_frame())
    .with('unsupported', () => m.files_note_unsupported())
    .otherwise(() => null);
}

function filesStatusLabel(status: UniversalTypes.FileStatus): string | null {
  return match(status)
    .with('ready', () => null)
    .with('pending', () => m.files_status_pending())
    .with('partial', () => m.files_status_partial())
    .with('failed', () => m.files_status_failed())
    .with('unsupported', () => m.files_status_unsupported())
    .with('encrypted', () => m.files_status_encrypted())
    .with('empty', () => m.files_status_empty())
    .exhaustive();
}

export function filesStatusText({ status, notes }: Pick<UniversalTypes.FileItem, 'status' | 'notes'>): string {
  const label = filesStatusLabel(status);

  const details = notes
    .filter((note) => note.code !== status)
    .map((note) => filesNote(note));

  return [label, ...(status === 'pending' ? [] : details)].filter((part) => part !== null).join(' ');
}

export function filesStatusLine(file: Pick<UniversalTypes.FileItem, 'status' | 'notes'>): string {
  return match(file.status)
    .with('unsupported', () => m.files_status_unsupported_short())
    .with('encrypted', () => m.files_status_encrypted_short())
    .with('empty', () => m.files_status_empty_short())
    .otherwise(() => filesStatusText(file));
}

export function filesSourceName({ source }: Pick<UniversalTypes.FileItem, 'source'>): string {
  return match(source)
    .with(P.nullish, () => m.files_added_you())
    .with({ conversation_title: P.string.minLength(1) }, (bot) => m.files_added_bot_chat({ bot: bot.bot_name, chat: bot.conversation_title }))
    .otherwise((bot) => m.files_added_bot({ bot: bot.bot_name }));
}

export function filesGroups({ files, group }: FilesTypes.FilesGroupParams): FilesTypes.FilesGroup[] {
  const groups = new Map<string, FilesTypes.FilesGroup>();

  for (const file of files) {
    const key = match(group)
      .with('kind', () => file.kind)
      .with('month', () => filesMonth(file.created_at))
      .with('tag', () => file.tags[0] ?? '')
      .exhaustive();

    const section = groups.get(key) ?? {
      key,
      label: filesLabelGroup({ file, group }),
      files: [],
    };

    section.files.push(file);
    groups.set(key, section);
  }

  return [...groups.values()].sort((left, right) => Number(left.key === '') - Number(right.key === ''));
}

function filesMonth(stamp: string): string {
  const date = new Date(stamp);

  return Number.isNaN(date.getTime()) ? stamp : `${String(date.getFullYear())}-${String(date.getMonth())}`;
}

function filesLabelGroup({ file, group }: FilesTypes.FilesGroupLabel): string {
  const date = new Date(file.created_at);

  return match(group)
    .with('kind', () => filesLabelKinds(file.kind))
    .with('month', () => (Number.isNaN(date.getTime()) ? file.created_at : new Intl.DateTimeFormat(getLocale(), { month: 'long', year: 'numeric' }).format(date)))
    .with('tag', () => file.tags[0] ?? m.files_untagged())
    .exhaustive();
}

export function filesSteps({ files, fileId }: FilesTypes.FilesStepParams): FilesTypes.FilesSteps {
  const index = files.findIndex((file) => file.id === fileId);

  return {
    previous: index > 0 ? files.at(index - 1) : undefined,
    next: index === -1 ? undefined : files.at(index + 1),
    position: index,
  };
}

export function filesHasPages({ cover }: Pick<UniversalTypes.FileItem, 'cover'>): boolean {
  return cover !== null;
}

export function filesPages({ cover, page_count: count }: Pick<UniversalTypes.FileItem, 'cover' | 'page_count'>): number {
  return cover === null ? 0 : Math.min(count ?? 1, FILES.pagesMax);
}

export function filesPageOf({ page, location }: Pick<UniversalTypes.FilePassage, 'page' | 'location'>): number | undefined {
  return page ?? location.page ?? location.slide;
}

export function filesAspect({ file, isCrop }: FilesTypes.FilesAspectParams): number {
  const own = file.cover ? file.cover.width / file.cover.height : undefined;

  return match({
    kind: file.kind,
    hasPages: filesHasPages(file),
    isCrop,
  })
    .with({ kind: 'image' }, () => own ?? FILES.aspects.image)
    .with({ kind: P.union('slides', 'video') }, ({ kind }) => own ?? FILES.aspects[kind])
    .with({ hasPages: true, isCrop: true }, () => FILES.aspects.crop)
    .with({ hasPages: true }, () => own ?? FILES.aspects.page)
    .with({ kind: P.union('audio', 'sheet', 'email', 'web', 'data') }, ({ kind }) => FILES.aspects[kind])
    .with({ isCrop: true }, () => FILES.aspects.crop)
    .with({ kind: P.union('text', 'pdf', 'document') }, () => FILES.aspects.page)
    .otherwise(() => FILES.aspects.blank);
}

export function filesStops(file: Pick<UniversalTypes.FileItem, 'cover' | 'page_count'>): number[] {
  const total = filesPages(file);
  const stops = Math.min(total, FILES.scrubMax);

  return Array.from({ length: stops }, (_, index) => (stops === 1 ? 1 : 1 + Math.round(index * (total - 1) / (stops - 1))));
}

export function filesLines({ text, location }: Pick<UniversalTypes.FilePassage, 'text' | 'location'>): FilesTypes.FilesLine[] {
  const first = location.line_start ?? 1;
  const lines: FilesTypes.FilesLine[] = [];
  let from = 0;

  for (const [index, line] of text.split('\n').entries()) {
    lines.push({
      from,
      to: from + line.length,
      number: first + index,
    });
    from += line.length + 1;
  }

  return lines;
}

function filesColumnIndex(column: string): number {
  return Array.from(column).reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0);
}

function filesColumnName(index: number): string {
  const rest = Math.floor(index / 26);

  return `${rest > 0 ? filesColumnName(rest - 1) : ''}${String.fromCharCode(65 + index % 26)}`;
}

function filesCells({ text, location, ordinal }: UniversalTypes.FilePassage): [string, string][] {
  return location.cells ?? text.split(' | ').map((value, index) => [`${filesColumnName(index)}${String(location.row ?? ordinal + 1)}`, value]);
}

export function filesGrids(passages: UniversalTypes.FilePassage[]): FilesTypes.FilesGrid[] {
  const sheets = new Map<string, Map<number, FilesTypes.FilesGridRow>>();

  for (const passage of passages) {
    const sheet = passage.location.sheet ?? '';
    const rows = sheets.get(sheet) ?? new Map<number, FilesTypes.FilesGridRow>();
    sheets.set(sheet, rows);

    for (const [coordinate, value] of filesCells(passage)) {
      const parts = /^(?<column>[A-Z]+)(?<row>\d+)$/u.exec(coordinate)?.groups;

      if (!parts) {
        continue;
      }

      const line = rows.get(Number(parts.row)) ?? { number: Number(parts.row), cells: new Map<string, string>(), passage };
      line.cells.set(parts.column, value);
      rows.set(line.number, line);
    }
  }

  return [...sheets].map(([sheet, rows]) => ({
    sheet,
    columns: [...new Set([...rows.values()].flatMap((row) => [...row.cells.keys()]))]
      .sort((left, right) => filesColumnIndex(left) - filesColumnIndex(right)),
    rows: [...rows.values()].sort((left, right) => left.number - right.number),
  }));
}

export function filesMail(passages: UniversalTypes.FilePassage[]): FilesTypes.FilesMail {
  const headers = new Map<string, string>();
  const first = passages.at(0);

  for (const line of first?.text.split('\n') ?? []) {
    const parts = /^(?<name>From|To|Cc|Subject|Date|Attachments):\s*(?<value>.*)$/u.exec(line)?.groups;

    if (!parts) {
      break;
    }

    headers.set(parts.name, parts.value);
  }

  return {
    subject: headers.get('Subject') ?? first?.heading ?? null,
    from: headers.get('From') ?? null,
    to: headers.get('To') ?? null,
    date: headers.get('Date') ?? null,
    attachments: headers.get('Attachments') ?? null,
    body: headers.size > 0 ? passages.slice(1) : passages,
  };
}

export function filesBars({ passages, duration }: FilesTypes.FilesBars): FilesTypes.FilesBar[] {
  const slice = duration / FILES.bars;

  const amounts = Array.from({ length: FILES.bars }, (_, index) => {
    const from = index * slice;

    return passages.reduce((sum, { text, location: { time_start_ms: start = 0, time_end_ms: end = start } }) => {
      const overlap = Math.max(0, Math.min(end, from + slice) - Math.max(start, from));

      return end > start ? sum + text.length * overlap / (end - start) : sum;
    }, 0);
  });

  const most = Math.max(...amounts, 1);

  return amounts.map((amount, index) => ({ position: index, at: (index + 0.5) * slice, amount: amount / most }));
}

export function filesCaptions(passages: UniversalTypes.FilePassage[]): string {
  const filesStamp = (milliseconds: number) => new Date(milliseconds).toISOString().slice(11, 23);

  const cues = passages.flatMap(({ text, location: { time_start_ms: start, time_end_ms: end } }) => (start === undefined || end === undefined
    ? []
    : [`${filesStamp(start)} --> ${filesStamp(end)}\n${text.replaceAll('-->', '→')}`]));

  return `data:text/vtt;charset=utf-8,${encodeURIComponent(['WEBVTT', ...cues].join('\n\n'))}`;
}
