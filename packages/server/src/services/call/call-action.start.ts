import { CALL } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { match, P } from 'ts-pattern';
import { callActionDelegate } from './call-action.delegate';
import { callActionEnd } from './call-action.end';
import { callActionFarewell } from './call-action.farewell';
import { callActionObserve } from './call-action.observe';
import { callQuerySettings } from './call-query.settings';
import { CALL_SERVICE } from './call.constants';
import { callDriverAttach, callDriverCreate, callDriverEnd } from './call.driver';
import { callPromptsGreeting, callPromptsPersona, callPromptsWarning } from './call.prompts';
import { callCaption, callEmit, callUsageToday } from './call.utils';
import type { CallLive, CallProviderEvent, CallRuntimeDeps } from '../../types/call.types';
import type { CallStarted, CallStartInput } from '@repo/contracts/universal';

export async function callActionStart(deps: CallRuntimeDeps, { botId, sdpOffer, replace, locale }: CallStartInput): Promise<CallStarted> {
  function callSchedule(call: CallLive) {
    const leftMs = call.endsAt - Date.now();

    const timers = [
      setTimeout(() => void callActionEnd(deps, { callId: call.id, reason: call.endsBy }), leftMs),
      ...match(leftMs > CALL.warningSeconds * 1000)
        .with(true, () => [setTimeout(() => {
          call.sideband.send({
            type: 'session.instructions.append',
            delegation_id: null,
            content: callPromptsWarning,
          });
          callEmit(call, { type: 'warning', secondsLeft: CALL.warningSeconds });
        }, leftMs - CALL.warningSeconds * 1000)])
        .with(false, () => [])
        .exhaustive(),
    ];

    call.unwatched = setTimeout(call.onUnwatched, CALL_SERVICE.unwatchedMs);
    call.aborts.signal.addEventListener('abort', () => [...timers, call.unwatched, call.farewell.timer].forEach(clearTimeout), { once: true });
  }

  function callFarewellAfterQuiet(call: CallLive) {
    clearTimeout(call.farewell.timer);

    if (call.aborts.signal.aborted) {
      return;
    }

    call.farewell.timer = setTimeout(() => void callActionFarewell(deps, call).catch((error: unknown) => log.warn({
      tag: 'call',
      message: 'Call goodbye could not be checked',
      callId: call.id,
      error,
    })), CALL_SERVICE.farewellQuietMs);
  }

  function callReceive(call: CallLive, event: CallProviderEvent) {
    match(event)
      .with({ type: 'session.input_transcript.delta' }, ({ delta, start_ms: startMs, end_ms: endMs }) => {
        clearTimeout(call.farewell.timer);
        call.clockAt = endMs === undefined ? call.clockAt : Math.min(call.clockAt, Date.now() - endMs);
        call.heard.push({ startMs, text: delta });
        callCaption(call, 'person', delta);
      })
      .with({ type: 'session.output_transcript.delta' }, ({ delta, end_ms: endMs }) => {
        call.spokenUntilMs = Math.max(call.spokenUntilMs, endMs ?? Number.POSITIVE_INFINITY);
        callCaption(call, 'bot', delta);
        callFarewellAfterQuiet(call);
      })
      .with({ type: 'session.delegation.created' }, ({ delegation, offset_ms: offsetMs }) => {
        call.farewell.delegated = call.lines.filter(({ speaker }) => speaker === 'person').at(-1) ?? null;
        void callActionDelegate(deps, {
          call,
          delegationId: delegation.id,
          offsetMs,
        });
      })
      .with({ type: 'session.closed' }, ({ reason }) => void callActionEnd(deps, {
        callId: call.id,
        reason: match(reason)
          .with('close_requested', 'remote_hangup', () => 'hangup' as const)
          .with('expired', () => 'limit' as const)
          .otherwise(() => 'lost' as const),
      }))
      .with({ type: 'error' }, ({ error }) => log.warn({
        tag: 'call',
        message: `Call provider answered ${error.code ?? 'an error'}`,
        callId: call.id,
      }))
      .exhaustive();
  }

  const callIsClosing = () => deps.state.isClosing;
  const settings = await callQuerySettings(deps);

  if (callIsClosing() || !settings.isAvailable) {
    throw new Errors.CALL_NOT_AVAILABLE();
  }

  const bot = await deps.bots.queries.get({ botId });

  if (deps.state.isStarting || (deps.state.current !== null && !replace)) {
    throw new Errors.CALL_BUSY();
  }

  deps.state.isStarting = true;

  try {
    await match(deps.state.current)
      .with(P.nonNullable, (current) => callActionEnd(deps, { callId: current.id, reason: 'replaced' }))
      .otherwise(() => undefined);

    const startedAt = Date.now();
    const leftMs = (settings.dailyMinutes * 60 - (await callUsageToday(deps.settings, startedAt)).seconds) * 1000;

    if (leftMs < CALL.warningSeconds * 1000) {
      throw new Errors.CALL_LIMIT_REACHED();
    }

    const { apiKey } = await deps.transcription.queries.export();

    if (apiKey === null) {
      throw new Errors.CALL_NOT_AVAILABLE();
    }

    const created = await callDriverCreate({
      apiKey,
      sdpOffer,
      instructions: callPromptsPersona(bot.name),
      voice: settings.voice,
    });

    const maxMs = settings.maxMinutes * 60_000;

    const call: CallLive = {
      id: crypto.randomUUID(),
      botId,
      botName: bot.name,
      startedAt,
      endsAt: startedAt + Math.min(maxMs, leftMs),
      endsBy: leftMs < maxMs ? 'daily_limit' : 'limit',
      sideband: { send: () => undefined, close: async () => undefined },
      lines: [],
      heard: [],
      heardUntilMs: 0,
      clockAt: Number.POSITIVE_INFINITY,
      spokenUntilMs: 0,
      farewell: { timer: undefined, checked: '', delegated: null },
      locale,
      approvals: new Map(),
      requests: [],
      listeners: new Set(),
      unwatched: undefined,
      onUnwatched: () => void callActionEnd(deps, { callId: call.id, reason: 'lost' }),
      aborts: new AbortController(),
      ending: null,
    };

    const sideband = callDriverAttach({
      apiKey,
      sessionId: created.sessionId,
      onEvent: (event) => callReceive(call, event),
      onClose: () => void callActionEnd(deps, { callId: call.id, reason: 'lost' }),
    });

    try {
      call.sideband = await sideband;

      if (callIsClosing() || !(await callQuerySettings(deps)).isAvailable) {
        throw new Errors.CALL_NOT_AVAILABLE();
      }
    } catch (error) {
      call.aborts.abort();
      await sideband.then((attached) => attached.close(), () => callDriverEnd({ apiKey, sessionId: created.sessionId }));

      throw error;
    }

    deps.state.current = call;
    call.startedAt = Date.now();
    callSchedule(call);
    call.sideband.send({
      type: 'session.instructions.append',
      delegation_id: null,
      content: callPromptsGreeting({ botName: bot.name, locale }),
    });
    callActionObserve(deps, call);
    log.info({
      tag: 'call',
      message: 'Call started',
      callId: call.id,
      botId,
      voice: settings.voice,
    });

    return { callId: call.id, sdpAnswer: created.sdpAnswer, endsAt: call.endsAt };
  } finally {
    deps.state.isStarting = false;
  }
}
