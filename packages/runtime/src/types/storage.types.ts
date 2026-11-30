import { z } from 'zod';
import type { SqliteDatabase } from '@earendil-works/chord/sqlite';
import type { SqliteTelemetry } from '@earendil-works/chord/telemetry-sqlite';
import type { JsonObject, Storage } from '@earendil-works/pi-durable';
import type * as TelemetryTypes from '@earendil-works/pi-telemetry';

export interface StorageLockParams {
  path: string;
}

export interface StorageApi {
  url: string;
  token: string;
}

export interface StorageServiceParams {
  root: string;
  api: StorageApi;
}

export interface StorageTelemetryParams extends StorageBotParams {
  api: StorageApi;
}

export interface StorageTelemetryDeps extends StorageTelemetryParams {
  database: SqliteDatabase;
  recorder: SqliteTelemetry;
  path: string;
  scope: string;
  state: { forwarding: Promise<void> | undefined; queued: Promise<void> | undefined; isAway: boolean; dropped: number; refused: number };
}

export interface StorageDriverParams {
  api: StorageApi;
  method: 'POST' | 'DELETE';
  path: string;
  body?: object;
}

export type StorageTelemetrySink = TelemetryTypes.TelemetryContext & TelemetryTypes.TelemetryStore & {
  metrics: TelemetryTypes.TelemetryMetrics;
  propagation: TelemetryTypes.TelemetryPropagation;
};

export type StorageTelemetryQuery = TelemetryTypes.TraceQuery;

const storageTelemetrySpanRow = z.object({
  id: z.string(),
  trace_id: z.string(),
  parent_id: z.string().nullable(),
  name: z.string().nullable(),
  started_ms: z.number(),
  ended_ms: z.number(),
  attributes: z.string(),
  events: z.string(),
  links: z.string(),
  status: z.string(),
});

const storageTelemetryMetricRow = z.object({
  interval_ms: z.number(),
  series_key: z.string(),
  name: z.string(),
  kind: z.enum(['counter', 'upDownCounter', 'histogram']),
  unit: z.string().nullable(),
  attributes: z.string(),
  count: z.number(),
  sum: z.number(),
  min: z.number(),
  max: z.number(),
});

export const storageTelemetrySpanRows = z.array(storageTelemetrySpanRow);
export const storageTelemetryMetricRows = z.array(storageTelemetryMetricRow);
export const storageTelemetryCounts = z.object({ spans: z.number(), metrics: z.number() });
export type StorageTelemetryCounts = z.infer<typeof storageTelemetryCounts>;

const storageAttributes = z.record(z.string(), z.union([
  z.string(), z.number(), z.boolean(), z.array(z.string()), z.array(z.number()), z.array(z.boolean()),
]));

const storageTelemetrySpanAnswer = z.object({
  id: z.string(),
  traceId: z.string(),
  parentId: z.string().nullable(),
  name: z.string().nullable(),
  startedMs: z.number(),
  endedMs: z.number(),
  attributes: z.string().transform((text) => storageAttributes.parse(JSON.parse(text))),
  events: z.string().transform((text) => z.array(z.object({
    name: z.string(),
    time_ms: z.number(),
    attributes: storageAttributes,
  }))
    .parse(JSON.parse(text))
    .map((event) => ({ name: event.name, timeMs: event.time_ms, attributes: event.attributes }))),
  links: z.string().transform((text) => z.array(z.object({
    trace_id: z.string(),
    span_id: z.string(),
    attributes: storageAttributes.optional(),
  }))
    .parse(JSON.parse(text))
    .map((link) => ({ traceId: link.trace_id, spanId: link.span_id, attributes: link.attributes }))),
  status: z.string().transform((text) => z.union([
    z.object({ status: z.literal('ok') }),
    z.object({ status: z.literal('error'), error: z.object({ name: z.string(), message: z.string() }).optional() }),
  ]).parse(JSON.parse(text))),
}).transform(({ parentId, name, ...span }) => ({ ...span, name: name ?? '', parentId: parentId ?? undefined }));

export const storageTelemetryTrace = z.object({ spans: z.array(storageTelemetrySpanAnswer) });

export const storageTelemetryTraces = z.object({
  traces: z.array(z.object({ traceId: z.string(), spans: z.array(storageTelemetrySpanAnswer) })),
  cursor: z.string().nullable(),
});

export const storageTelemetryMetrics = z.array(storageTelemetryMetricRow.omit({ series_key: true, interval_ms: true }).extend({
  intervalMs: z.number(),
  attributes: z.string().transform((text) => storageAttributes.parse(JSON.parse(text))),
}).transform(({ unit, ...metric }) => ({ ...metric, unit: unit ?? undefined })));

export const storageEmpty = z.null();

export interface StorageBotParams {
  botId: string;
}

export interface StorageCarryParams extends StorageBotParams {
  carry: JsonObject;
}

export interface StorageTelemetry {
  telemetry: StorageTelemetrySink;
  close(): Promise<void>;
}

export interface StorageService {
  open(params: StorageBotParams): Promise<Storage>;
  openTelemetry(params: StorageBotParams): Promise<StorageTelemetry>;
  reset(params: StorageBotParams): Promise<void>;
  remove(params: StorageBotParams): Promise<void>;
  saveCarry(params: StorageCarryParams): Promise<void>;
  readCarry(params: StorageBotParams): Promise<JsonObject | null>;
  removeCarry(params: StorageBotParams): Promise<void>;
}
