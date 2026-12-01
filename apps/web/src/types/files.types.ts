import type * as UniversalTypes from '@repo/contracts/universal';
import type { CSSProperties } from 'react';
import type { z } from 'zod';

export interface FilesIdParams {
  fileId: string;
}

export interface FilesIdsParams {
  fileIds: string[];
}

export interface FilesListParams {
  isTrashed: boolean;
  isEnabled?: boolean;
}

export interface FilesRequest<T extends z.ZodType> {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: object;
  schema: T;
  signal?: AbortSignal;
}

export interface FilesProblemParams {
  error: Error | null;
  failed: string;
}

export interface FilesTextDraftParams {
  initial: string;
  onCommit: (text: string) => boolean;
}

export interface FilesUpdate extends FilesIdParams {
  name?: string;
  tags?: string[];
}

export interface FilesTagging extends FilesIdsParams {
  add: string[];
  remove: string[];
}

export interface FilesUpload {
  id: string;
  file: File;
}

export interface FilesUploadSend extends FilesUpload {
  ticket: UniversalTypes.FileTicket;
  onProgress: (fraction: number) => void;
}

export interface FilesUploadState extends FilesUpload {
  mutationId: number;
  status: 'idle' | 'pending' | 'success' | 'error';
  error: Error | null;
}

export interface FilesChange extends FilesIdsParams {
  change: (file: UniversalTypes.FileItem) => UniversalTypes.FileItem;
}

export interface FilesPageParams extends FilesIdParams {
  page: number;
}

export interface FilesContentParams extends FilesIdParams {
  isInline: boolean;
}

export interface FilesGroupParams {
  files: UniversalTypes.FileItem[];
  group: UniversalTypes.FileGroup;
}

export interface FilesGroupLabel {
  file: UniversalTypes.FileItem;
  group: UniversalTypes.FileGroup;
}

export interface FilesGroup {
  key: string;
  label: string;
  files: UniversalTypes.FileItem[];
}

export interface FilesPlaceParams {
  file: Pick<UniversalTypes.FileItem, 'kind'>;
  passage: Pick<UniversalTypes.FilePassage, 'page' | 'location'>;
}

export interface FilesAspectParams {
  file: UniversalTypes.FileItem;
  isCrop: boolean;
}

export interface FilesSlice {
  text: string;
  ranges: UniversalTypes.FileHit['ranges'];
  from: number;
  to: number;
}

export interface FilesSegment {
  key: number;
  text: string;
  isMarked: boolean;
}

export interface FilesLine {
  from: number;
  to: number;
  number: number;
}

export interface FilesGridRow {
  number: number;
  cells: Map<string, string>;
  passage: UniversalTypes.FilePassage;
}

export interface FilesGrid {
  sheet: string;
  columns: string[];
  rows: FilesGridRow[];
}

export interface FilesMail {
  subject: string | null;
  from: string | null;
  to: string | null;
  date: string | null;
  attachments: string | null;
  body: UniversalTypes.FilePassage[];
}

export interface FilesStepParams extends FilesIdParams {
  files: UniversalTypes.FileItem[];
}

export interface FilesSteps {
  previous: UniversalTypes.FileItem | undefined;
  next: UniversalTypes.FileItem | undefined;
  position: number;
}

export interface FilesPassageParams {
  file: Pick<UniversalTypes.FileItem, 'id' | 'status'>;
  passageId: string | undefined;
  isWhole: boolean;
}

export interface FilesBars {
  passages: UniversalTypes.FilePassage[];
  duration: number;
}

export interface FilesDownload {
  name: string;
  url: string;
}

export interface FilesRename extends FilesIdParams {
  name: string;
}

export interface FilesHomeStyle extends CSSProperties {
  '--files-cover': string;
}

export interface FilesScaleStyle extends CSSProperties {
  '--spacing': string;
}

export interface FilesBar {
  position: number;
  at: number;
  amount: number;
}

export interface FilesDownloadParams {
  files: UniversalTypes.FileItem[];
}

export interface FilesQueryParams {
  text: string;
  isTyping: boolean;
}

export interface FilesQuery {
  q: string | undefined;
  tag: string | undefined;
}

export type FilesResult = UniversalTypes.FileSearchResult['files'][number];

export interface FilesResultHit {
  file: UniversalTypes.FileItem;
  hit: UniversalTypes.FileHit;
}

export interface FilesResultStep extends FilesIdParams {
  passageId: string | undefined;
}

export interface FilesResultStepParams extends FilesResultStep {
  results: FilesResult[];
}

export interface FilesResultSteps {
  previous: FilesResultStep | undefined;
  next: FilesResultStep | undefined;
  position: number;
  total: number;
}

export interface FilesHitParams {
  file: UniversalTypes.FileItem;
  hit: UniversalTypes.FileHit;
}

export interface FilesRenderedParams {
  file: UniversalTypes.FileItem;
  page: number;
}

export interface FilesExcerpt {
  text: string;
  ranges: UniversalTypes.FileHit['ranges'];
  room: number;
}

export interface FilesWallParams {
  hits: FilesResultHit[];
  width: number;
}

export interface FilesWallTile extends FilesResultHit {
  height: number;
  width: number;
}

export interface FilesFilterParams {
  file: UniversalTypes.FileItem;
  params: UniversalTypes.FileResultsSearch;
}

export interface FilesFilterChip {
  key: 'tag' | 'kind' | 'added_after' | 'added_before' | 'status';
  label: string;
}

export interface FilesNameRanges {
  name: string;
  query: string;
}

export interface FilesCropParams {
  marks: UniversalTypes.FileMark[];
}

export interface FilesCrop {
  zoom: number;
  left: number;
  middle: number;
}

export interface FilesWalk {
  tiles: HTMLElement[];
  key: string;
}

export interface FilesSeek {
  player: HTMLMediaElement | null;
  start: number | undefined;
}
