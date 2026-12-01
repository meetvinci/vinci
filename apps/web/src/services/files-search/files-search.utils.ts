import { m } from '@repo/i18n/client';
import { match, P } from 'ts-pattern';
import { FILES } from '@/services/files/files.constants';
import { filesAspect, filesDay, filesHasPages, filesLabelKinds, filesPageOf, filesPages, filesPlace } from '@/services/files/files.utils';
import type * as FilesTypes from '@/types/files.types';
import type * as UniversalTypes from '@repo/contracts/universal';

export function filesSearchParse({ text, isTyping }: FilesTypes.FilesQueryParams): FilesTypes.FilesQuery {
  const pattern = isTyping
    ? /(?:^|\s)#(?:"(?<phrase>[^"]+)"|(?<word>[^\s#"]+))(?=\s)/u
    : /(?:^|\s)#(?:"(?<phrase>[^"]+)"|(?<word>[^\s#"]+))(?=\s|$)/u;

  const found = pattern.exec(text);
  const rest = (found ? text.replace(found[0], '') : text).trim();
  const q = isTyping ? rest.replace(/(?:^|\s)#\S*$/u, '') : rest.replaceAll(/(?<=^|\s)#(?=\S)/gu, '');

  return { q: q === '' ? undefined : q, tag: (found?.groups?.phrase ?? found?.groups?.word)?.trim().toLowerCase() };
}

export function filesSearchTag(tag: string): string {
  return /\s/u.test(tag) ? `#"${tag}"` : `#${tag}`;
}

function filesSearchDay(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00`);
  day.setDate(day.getDate() + days);

  return day.toISOString();
}

export function filesSearchBody({ q, tag, kind, added_after: after, added_before: before }: UniversalTypes.FileResultsSearch) {
  return {
    query: q ?? '',
    tag,
    kind,
    added_after: after && filesSearchDay(after, 0),
    added_before: before && filesSearchDay(before, 1),
  };
}

export function filesSearchIsMatch({ file, params }: FilesTypes.FilesFilterParams): boolean {
  const { added_after: after, added_before: before, tag } = filesSearchBody(params);

  const isInStatus = match(params.status)
    .with(undefined, () => true)
    .with('reading', () => file.status === 'pending')
    .with('unreadable', () => !['ready', 'partial', 'pending'].includes(file.status))
    .exhaustive();

  return isInStatus
    && (tag === undefined || file.tags.includes(tag))
    && (params.kind === undefined || file.kind === params.kind)
    && (after === undefined || Date.parse(file.created_at) >= Date.parse(after))
    && (before === undefined || Date.parse(file.created_at) < Date.parse(before));
}

export function filesSearchFilters(params: UniversalTypes.FileResultsSearch): FilesTypes.FilesFilterChip[] {
  const { tag, kind, added_after: after, added_before: before, status } = params;

  const chips: (FilesTypes.FilesFilterChip | undefined)[] = [
    status && { key: 'status', label: filesSearchLabel(status) },
    tag === undefined ? undefined : { key: 'tag', label: m.files_filter_tag({ tag }) },
    kind && { key: 'kind', label: filesLabelKinds(kind) },
    after === undefined ? undefined : { key: 'added_after', label: m.files_filter_since({ day: filesDay(`${after}T00:00:00`) }) },
    before === undefined ? undefined : { key: 'added_before', label: m.files_filter_until({ day: filesDay(`${before}T00:00:00`) }) },
  ];

  return chips.filter((chip) => chip !== undefined);
}

function filesSearchLabel(status: UniversalTypes.FileCoverage): string {
  return match(status)
    .with('reading', () => m.files_coverage_reading_title())
    .with('unreadable', () => m.files_coverage_unreadable_title())
    .exhaustive();
}

export function filesSearchUnits({ text, ranges }: Pick<UniversalTypes.FileHit, 'text' | 'ranges'>): UniversalTypes.FileHit['ranges'] {
  const points = Array.from(text);

  if (points.length === text.length) {
    return ranges;
  }

  const filesSearchUnit = (point: number) => points.slice(0, point).join('').length;

  return ranges.map(([start, end]) => [filesSearchUnit(start), filesSearchUnit(end)]);
}

export function filesSearchExcerpt({ text, ranges, room }: FilesTypes.FilesExcerpt): number {
  const first = Math.min(...ranges.map(([start]) => start));

  if (!Number.isFinite(first) || first + (text.slice(0, first).split('\n').length - 1) * FILES.lineWidth <= room) {
    return 0;
  }

  const from = Math.max(0, first - room);
  const window = text.slice(from, first);
  const sentence = /(?:[!.?…]["')\]”]?\s+|\n)/u.exec(window);
  const word = /\s+/u.exec(window);
  const boundary = sentence ?? word;

  return boundary ? from + boundary.index + boundary[0].length : first;
}

export function filesSearchCarries({ file, hit }: FilesTypes.FilesHitParams): boolean {
  const page = filesPageOf(hit) ?? 1;

  return match({
    kind: file.kind,
    hasPages: filesHasPages(file),
    isRendered: filesSearchIsRendered({ file, page }),
  })
    .with({ kind: 'image' }, () => false)
    .with({
      kind: P.not('video'),
      hasPages: true,
      isRendered: true,
    }, () => hit.marks.some((mark) => mark.page === page))
    .otherwise(() => true);
}

export function filesSearchIsMarked({ file, hit }: FilesTypes.FilesHitParams): boolean {
  return file.kind !== 'image' || hit.marks.length === 0;
}

export function filesSearchHits(results: FilesTypes.FilesResult[]): FilesTypes.FilesResultHit[] {
  return results
    .flatMap(({ file, hits }) => hits.map((hit) => ({ file, hit })))
    .sort((left, right) => Number(right.hit.closeness === 'words') - Number(left.hit.closeness === 'words') || right.hit.score - left.hit.score);
}

export function filesSearchSteps({ results, fileId, passageId }: FilesTypes.FilesResultStepParams): FilesTypes.FilesResultSteps {
  const steps = results.flatMap(({ file, hits }): FilesTypes.FilesResultStep[] => (hits.length > 0
    ? hits.map((hit) => ({ fileId: file.id, passageId: hit.id }))
    : [{ fileId: file.id, passageId: undefined }]));

  const exact = steps.findIndex((step) => step.fileId === fileId && step.passageId === passageId);
  const position = exact === -1 ? steps.findIndex((step) => step.fileId === fileId) : exact;

  return {
    previous: position > 0 ? steps.at(position - 1) : undefined,
    next: position === -1 ? undefined : steps.at(position + 1),
    position,
    total: steps.length,
  };
}

export function filesSearchTiles(hits: FilesTypes.FilesResultHit[]): FilesTypes.FilesResultHit[] {
  const shown = new Map<string, number>();

  return hits.filter(({ file }) => {
    const count = shown.get(file.id) ?? 0;
    shown.set(file.id, count + 1);

    return count < FILES.tilesPerFile;
  });
}

function filesSearchAspect({ file }: FilesTypes.FilesResultHit): number {
  return Math.min(FILES.coverAspectMax, Math.max(FILES.coverAspectMin, filesAspect({ file, isCrop: true })));
}

export function filesSearchRows({ hits, width }: FilesTypes.FilesWallParams): FilesTypes.FilesWallTile[][] {
  if (width === 0) {
    return [];
  }

  if (width < FILES.narrow) {
    return hits.map((item) => {
      const aspect = filesSearchAspect(item);
      const height = Math.min(width / aspect, FILES.listHeight);

      return [{
        ...item,
        height,
        width: Math.min(width, height * aspect),
      }];
    });
  }

  const rows: FilesTypes.FilesResultHit[][] = [];
  let row: FilesTypes.FilesResultHit[] = [];

  const filesSearchFill = (items: FilesTypes.FilesResultHit[]) => {
    const room = width - FILES.wallGap * (items.length - 1);

    return room / items.reduce((sum, item) => sum + filesSearchAspect(item), 0);
  };

  const filesSearchOff = (items: FilesTypes.FilesResultHit[]) => Math.abs(Math.log(filesSearchFill(items) / FILES.wallHeight));

  for (const item of hits) {
    const wider = [...row, item];

    if (row.length > 0 && filesSearchFill(wider) < FILES.wallHeight && filesSearchOff(row) < filesSearchOff(wider)) {
      rows.push(row);
      row = [item];
    } else {
      row = wider;
    }
  }

  return [...rows, row].filter((items) => items.length > 0).map((items, index) => {
    const fill = filesSearchFill(items);
    const height = index === rows.length && fill > FILES.wallHeight * 1.15 ? FILES.wallHeight : fill;

    return items.map((item) => ({
      ...item,
      height,
      width: height * filesSearchAspect(item),
    }));
  });
}

export function filesSearchCrop({ marks }: FilesTypes.FilesCropParams): FilesTypes.FilesCrop {
  if (marks.length === 0) {
    return {
      zoom: 1,
      left: 0,
      middle: 0,
    };
  }

  const left = Math.max(0, Math.min(...marks.map((mark) => mark.x)) - FILES.cropMargin);
  const right = Math.min(1, Math.max(...marks.map((mark) => mark.x + mark.w)) + FILES.cropMargin);
  const top = Math.min(...marks.map((mark) => mark.y));
  const bottom = Math.max(...marks.map((mark) => mark.y + mark.h));
  const view = Math.max(1 / FILES.cropZoom, right - left);
  const centered = (1 - view) / 2;

  return {
    zoom: 1 / view,
    left: Math.max(0, Math.min(1 - view, Math.max(right - view, Math.min(left, centered)))),
    middle: (top + bottom) / 2,
  };
}

export function filesSearchName({ name, query }: FilesTypes.FilesNameRanges): UniversalTypes.FileHit['ranges'] {
  const phrases = [...query.matchAll(/["“„«](?<phrase>[^"“”„«»]+)["“”»]/gu)].flatMap((found) => found.groups?.phrase ?? []);
  const terms = phrases.length > 0 ? phrases : query.split(/\s+/u);

  return terms.flatMap((term) => {
    const word = term.replaceAll(/^[^\p{L}\p{N}\p{S}]+|[^\p{L}\p{N}\p{S}]+$/gu, '');

    if (word === '') {
      return [];
    }

    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${word.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`)}`, 'giu');

    return [...name.matchAll(pattern)].map((found): [number, number] => [found.index, found.index + found[0].length]);
  });
}

export function filesSearchWalk({ tiles, key }: FilesTypes.FilesWalk): HTMLElement | undefined {
  const index = tiles.findIndex((tile) => tile === document.activeElement);

  if (index === -1) {
    return tiles.at(0);
  }

  const here = tiles[index].getBoundingClientRect();
  const middle = here.left + here.width / 2;

  const filesSearchNear = (candidates: HTMLElement[]) => {
    const tops = candidates.map((tile) => tile.getBoundingClientRect().top);
    const edge = key === 'down' ? Math.min(...tops) : Math.max(...tops);

    const filesSearchDistance = (tile: HTMLElement) => {
      const { left, width } = tile.getBoundingClientRect();

      return Math.abs(left + width / 2 - middle);
    };

    return candidates
      .filter((tile) => Math.abs(tile.getBoundingClientRect().top - edge) < 4)
      .sort((left, right) => filesSearchDistance(left) - filesSearchDistance(right))
      .at(0);
  };

  return match(key)
    .with('left', () => (index > 0 ? tiles.at(index - 1) : undefined))
    .with('right', () => tiles.at(index + 1))
    .with('up', () => filesSearchNear(tiles.filter((tile) => tile.getBoundingClientRect().top < here.top - 4)))
    .with('down', () => filesSearchNear(tiles.filter((tile) => tile.getBoundingClientRect().top > here.top + 4)))
    .otherwise(() => undefined);
}

export function filesSearchPlace({ file, hit }: FilesTypes.FilesHitParams): string {
  const before = hit.text.slice(0, hit.ranges.at(0)?.[0] ?? 0).split('\n').length - 1;
  const { line_start: line } = hit.location;

  return filesPlace({ file, passage: { ...hit, location: line === undefined ? hit.location : { ...hit.location, line_start: line + before } } });
}

export function filesSearchWhere({ file, hit }: FilesTypes.FilesHitParams): string {
  const place = filesSearchPlace({ file, hit });

  return match({ kind: file.kind, heading: hit.heading })
    .with({ kind: P.union('pdf', 'document', 'text', 'other'), heading: P.string.minLength(1) }, ({ heading }) => m.files_place_heading({ place, heading }))
    .otherwise(() => place);
}

export function filesSearchSource({ source }: Pick<UniversalTypes.FileItem, 'source'>): string {
  return match(source)
    .with(P.nullish, () => m.files_by_you())
    .with({ conversation_title: P.string.minLength(1) }, (bot) => m.files_by_bot_chat({ bot: bot.bot_name, chat: bot.conversation_title }))
    .otherwise((bot) => m.files_by_bot({ bot: bot.bot_name }));
}

export function filesSearchIsRendered({ file, page }: FilesTypes.FilesRenderedParams): boolean {
  return page <= filesPages(file);
}

export function filesSearchSegments({ text, ranges, from, to }: FilesTypes.FilesSlice): FilesTypes.FilesSegment[] {
  const inside = ranges
    .map(([start, end]) => [Math.max(start, from), Math.min(end, to)] as const)
    .filter(([start, end]) => end > start)
    .sort(([left], [right]) => left - right);

  const segments: FilesTypes.FilesSegment[] = [];
  let at = from;

  for (const [start, end] of inside) {
    if (start > at) {
      segments.push({
        key: at,
        text: text.slice(at, start),
        isMarked: false,
      });
    }

    if (end > at) {
      segments.push({
        key: Math.max(start, at),
        text: text.slice(Math.max(start, at), end),
        isMarked: true,
      });
      at = end;
    }
  }

  return at < to ? [...segments, { key: at, text: text.slice(at, to), isMarked: false }] : segments;
}

export function filesSearchSeek({ player, start }: FilesTypes.FilesSeek): void {
  if (player && start !== undefined) {
    player.currentTime = start / 1000;
  }
}
