import { isAppError } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { match } from 'ts-pattern';
import * as StorageTypes from '../../types/storage.types';
import { STORAGE } from './storage.constants';
import { storageDriverRequest } from './storage.driver';
import { storageCountRows } from './storage.utils';

// SAFETY: one forward at a time, in order, and at most one more waiting for it, which every caller meanwhile shares and which is skipped when the one before it found the API away: a caller waits for one request, and a slow API never builds a line of them. Rows leave memory once the API has them, no longer has the bot, or refuses the batch (a 4xx but 401: sending it again would only hold up the bot's later telemetry); while the API is away they wait, up to STORAGE.telemetryBufferRows per table, and the oldest past that are dropped. Drops are logged as counts, never values.
export function storageActionForward(deps: StorageTypes.StorageTelemetryDeps): Promise<void> {
  const { database, api, path, botId, state } = deps;

  const storageForwardSend = async (): Promise<void> => {
    const [spans, metrics] = await Promise.all([
      database.all(`SELECT id, trace_id, parent_id, name, started_ms, ended_ms, attributes, events, links, status FROM (
        SELECT *, sum(length(attributes) + length(events) + length(links)) OVER (ORDER BY started_ms, id) - (length(attributes) + length(events) + length(links)) AS preceding_bytes
        FROM telemetry_spans
      ) WHERE preceding_bytes < ? ORDER BY started_ms, id LIMIT ?`, STORAGE.telemetryBatchBytes, STORAGE.telemetryBatch).then((rows) => StorageTypes.storageTelemetrySpanRows.parse(rows)),
      database.all('SELECT * FROM telemetry_metrics ORDER BY interval_ms, series_key LIMIT ?', STORAGE.telemetryBatch).then((rows) => StorageTypes.storageTelemetryMetricRows.parse(rows)),
    ]);

    if (spans.length + metrics.length === 0) {
      return;
    }

    try {
      await storageDriverRequest({
        api,
        method: 'POST',
        path,
        body: { scope: deps.scope, spans, metrics },
      }, StorageTypes.storageEmpty);
    } catch (error) {
      const isRefused = isAppError(error) && error.code === 'INTERNAL_ERROR' && error.internal.startsWith(STORAGE.telemetryRefused);

      state.refused += isRefused ? spans.length + metrics.length : 0;

      if (!isRefused && (!isAppError(error) || error.code !== 'NOT_FOUND')) {
        const counts = await storageCountRows(database);
        const excess = { spans: Math.max(0, counts.spans - STORAGE.telemetryBufferRows), metrics: Math.max(0, counts.metrics - STORAGE.telemetryBufferRows) };

        await database.transaction(async (transaction) => {
          await transaction.run('DELETE FROM telemetry_spans WHERE id IN (SELECT id FROM telemetry_spans ORDER BY started_ms, id LIMIT ?)', excess.spans);
          await transaction.run('DELETE FROM telemetry_metrics WHERE rowid IN (SELECT rowid FROM telemetry_metrics ORDER BY interval_ms LIMIT ?)', excess.metrics);
        });

        state.dropped += excess.spans + excess.metrics;
        state.isAway = true;

        return;
      }
    }

    await database.transaction(async (transaction) => {
      await transaction.run('DELETE FROM telemetry_spans WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(spans.map(({ id }) => id)));
      await transaction.run(
        'DELETE FROM telemetry_metrics WHERE EXISTS (SELECT 1 FROM json_each(?) sent WHERE sent.value ->> 0 = interval_ms AND sent.value ->> 1 = series_key)',
        JSON.stringify(metrics.map((metric) => [metric.interval_ms, metric.series_key])),
      );
    });

    return storageForwardSend();
  };

  const storageForwardRun = (): Promise<void> => {
    state.isAway = false;

    return Promise.resolve()
      .then(async () => {
        await deps.recorder.flush();
        await storageForwardSend();

        if (state.refused > 0) {
          log.warn({
            tag: 'telemetry',
            message: 'Telemetry the API refused was dropped',
            botId,
            dropped: state.refused,
          });
          state.refused = 0;
        }

        if (state.dropped > 0) {
          log.warn({
            tag: 'telemetry',
            message: 'Telemetry dropped while the API was away',
            botId,
            dropped: state.dropped,
          });
          state.dropped = 0;
        }
      })
      .catch((error: unknown) => log.warn({
        tag: 'telemetry',
        message: 'Cannot send telemetry',
        botId,
        error,
      }));
  };

  return match(state.forwarding)
    .with(undefined, () => {
      const forwarding = storageForwardRun().finally(() => {
        state.forwarding = undefined;
      });

      state.forwarding = forwarding;

      return forwarding;
    })
    .otherwise((forwarding) => {
      state.queued ??= forwarding.then(() => {
        state.queued = undefined;

        return match(state.isAway)
          .with(true, () => undefined)
          .with(false, () => storageActionForward(deps))
          .exhaustive();
      });

      return state.queued;
    });
}
