import { openNodeSqliteDatabase } from '@earendil-works/chord/sqlite/node';
import { createSqliteTelemetry } from '@earendil-works/chord/telemetry-sqlite';
import { log } from '@repo/logger/server';
import * as StorageTypes from '../../types/storage.types';
import { storageActionForward } from './storage-action.forward';
import { STORAGE } from './storage.constants';
import { storageDriverRequest } from './storage.driver';

// SAFETY: chord's own recorder keeps span ids, links, propagation and metric intervals and records into memory, never waiting on the API, so a turn never does; its settled rows go to the API every two seconds and before every read.
export async function makeStorageTelemetryService({ botId, api }: StorageTypes.StorageTelemetryParams): Promise<StorageTypes.StorageTelemetry> {
  const database = await openNodeSqliteDatabase(':memory:');

  try {
    const deps: StorageTypes.StorageTelemetryDeps = {
      botId,
      api,
      database,
      recorder: await createSqliteTelemetry(database, { retentionMs: STORAGE.telemetryRetentionMs }),
      path: `/${botId}/telemetry`,
      scope: crypto.randomUUID(),
      state: { forwarding: Promise.resolve(), dropped: 0, refused: 0 },
    };

    const timer = setInterval(() => void storageActionForward(deps), STORAGE.telemetryForwardMs);
    timer.unref();

    return {
      telemetry: {
        metrics: deps.recorder.metrics,
        propagation: deps.recorder.propagation,
        startSpan: (options, callback) => deps.recorder.startSpan(options, callback),
        getTrace: async (traceId) => {
          await storageActionForward(deps);

          const { spans } = await storageDriverRequest({
            api,
            method: 'POST',
            path: `${deps.path}/trace`,
            body: { traceId },
          }, StorageTypes.storageTelemetryTrace);

          return spans.length > 0 ? { traceId, spans } : undefined;
        },
        findTraces: async (query) => {
          await storageActionForward(deps);

          const { traces, cursor } = await storageDriverRequest({
            api,
            method: 'POST',
            path: `${deps.path}/traces`,
            body: { ...query, attributes: query?.attributes && JSON.stringify(query.attributes) },
          }, StorageTypes.storageTelemetryTraces);

          return { traces, cursor: cursor ?? undefined };
        },
        findMetrics: async (query) => {
          await storageActionForward(deps);

          return storageDriverRequest({
            api,
            method: 'POST',
            path: `${deps.path}/metrics`,
            body: { ...query, attributes: query.attributes && JSON.stringify(query.attributes) },
          }, StorageTypes.storageTelemetryMetrics);
        },
      },
      close: async () => {
        clearInterval(timer);
        await deps.recorder.close();
        await storageActionForward(deps);

        const left = StorageTypes.storageTelemetryCounts.parse(await database.get('SELECT (SELECT count(*) FROM telemetry_spans) AS spans, (SELECT count(*) FROM telemetry_metrics) AS metrics'));

        if (left.spans + left.metrics > 0) {
          log.warn({
            tag: 'telemetry',
            message: 'Telemetry dropped at close while the API was away',
            botId,
            dropped: left.spans + left.metrics,
          });
        }

        await database.close();
      },
    };
  } catch (error) {
    await database.close();
    throw error;
  }
}
