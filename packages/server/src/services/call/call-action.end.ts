import { log } from '@repo/logger/server';
import { match } from 'ts-pattern';
import { callActionSummarize } from './call-action.summarize';
import { CALL_SERVICE } from './call.constants';
import { callEmit, callUsageToday } from './call.utils';
import type { CallEndParams, CallLive, CallRuntimeDeps } from '../../types/call.types';
import type { CallEndResult } from '@repo/contracts/universal';

export async function callActionEnd(deps: CallRuntimeDeps, { callId, reason }: CallEndParams): Promise<CallEndResult> {
  const call = deps.state.current;

  async function callEnd(live: CallLive) {
    const endedAt = Date.now();
    const seconds = Math.max(0, Math.floor((endedAt - live.startedAt) / 1000));
    deps.state.current = null;
    live.aborts.abort();
    callEmit(live, {
      type: 'state',
      state: 'ended',
      reason,
      durationSeconds: seconds,
    });
    live.listeners.clear();
    log.info({
      tag: 'call',
      message: 'Call ended',
      callId: live.id,
      reason,
    });

    await live.sideband.close().catch(() => undefined);

    await callUsageToday(deps.settings, endedAt)
      .then((usage) => deps.settings.actions.set({
        records: [{ key: CALL_SERVICE.usageSetting, value: JSON.stringify({ ...usage, seconds: usage.seconds + seconds }) }],
      }))
      .catch((error: unknown) => log.warn({
        tag: 'call',
        message: 'Call minutes were not saved',
        error,
      }));

    const summary = callActionSummarize(deps, {
      call: live,
      seconds,
      signal: deps.state.summaryAborts.signal,
    })
      .catch((error: unknown) => log.warn({
        tag: 'call',
        message: 'Call summary was not submitted',
        error,
      }))
      .finally(() => deps.state.summaries.delete(summary));

    deps.state.summaries.add(summary);

    return seconds;
  }

  return match(call)
    .with({ id: callId }, async (live) => {
      live.ending ??= callEnd(live);

      return { isEnded: true, durationSeconds: await live.ending };
    })
    .otherwise(() => ({ isEnded: false, durationSeconds: null }));
}
