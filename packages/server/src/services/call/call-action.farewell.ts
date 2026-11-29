import { log } from '@repo/logger/server';
import { setTimeout as sleep } from 'node:timers/promises';
import { callActionEnd } from './call-action.end';
import { CALL_SERVICE } from './call.constants';
import { callPromptsFarewellQuestion } from './call.prompts';
import { callCap, callTranscript } from './call.utils';
import type { CallLive, CallRuntimeDeps } from '../../types/call.types';

export async function callActionFarewell(deps: CallRuntimeDeps, call: CallLive) {
  const reply = call.lines.at(-1);
  const said = call.lines.at(-2);

  if (call.ending !== null || reply?.speaker !== 'bot' || said?.speaker !== 'person' || said === call.farewell.delegated) {
    return;
  }

  const callFarewellKey = () => `${String(call.lines.length)}:${reply.text}`;
  const key = callFarewellKey();

  if (key === call.farewell.checked) {
    return;
  }

  call.farewell.checked = key;

  const bot = await deps.bots.queries.get({ botId: call.botId });

  const answers = await deps.providers.actions.classify({
    apiKey: null,
    provider: bot.modelProvider,
    signal: call.aborts.signal,
    state: {
      recent: callTranscript(call.lines.slice(-CALL_SERVICE.farewellLines, -2), call.botName),
      personSaid: callCap(said.text, CALL_SERVICE.farewellLineMaxChars),
      voiceReplied: callCap(reply.text, CALL_SERVICE.farewellLineMaxChars),
    },
    questions: { ended: callPromptsFarewellQuestion() },
  });

  if ((answers?.ended ?? 0) < CALL_SERVICE.farewellThreshold) {
    return;
  }

  const spokenEnd = call.clockAt + call.spokenUntilMs + CALL_SERVICE.farewellTailMs;
  const waitMs = Math.min(Math.max(0, spokenEnd - Date.now()), CALL_SERVICE.farewellMaxWaitMs);
  const isEnded = await sleep(waitMs, false, { signal: call.aborts.signal }).catch(() => true);

  if (isEnded || callFarewellKey() !== key || said === call.farewell.delegated) {
    return;
  }

  log.info({
    tag: 'call',
    message: 'The person said goodbye; ending the call',
    callId: call.id,
  });
  await callActionEnd(deps, { callId: call.id, reason: 'goodbye' });
}
