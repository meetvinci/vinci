import { BACKGROUND_CONTEXT, withAbortSignal } from '@earendil-works/chord/context';
import { ENTRY } from '@repo/contracts/universal';
import { log } from '@repo/logger/server';
import { match } from 'ts-pattern';
import { CALL_SERVICE } from './call.constants';
import { callPromptsLonger, callPromptsRequest, callPromptsSlow, callPromptsUnanswered, callPromptsUnheard, callPromptsWorking } from './call.prompts';
import { callCap, callHeardBefore, callSpokenCut } from './call.utils';
import type { CallDelegateParams, CallRequest, CallServiceDeps } from '../../types/call.types';

export async function callActionDelegate(deps: CallServiceDeps, { call, delegationId, offsetMs }: CallDelegateParams) {
  const { signal } = call.aborts;
  const answerTimeout = AbortSignal.timeout(CALL_SERVICE.answerTimeoutMs);

  const callInstruct = (content: string) => call.sideband.send({
    type: 'session.instructions.append',
    delegation_id: delegationId,
    content,
  });

  await new Promise((resolve) => {
    setTimeout(resolve, CALL_SERVICE.heardSettleMs);
  });

  if (call.ending !== null) {
    return;
  }

  const text = callHeardBefore(call, offsetMs);
  const working = setTimeout(() => callInstruct(callPromptsWorking), CALL_SERVICE.workingAfterMs);

  try {
    await match(text)
      .with('', async () => callInstruct(callPromptsUnheard))
      .otherwise(async (request) => {
        const work: CallRequest = { text: request, reply: null, isDone: false, tools: [], approvals: [] };
        call.requests.push(work);

        const result = await deps.bots.actions.configure({ botId: call.botId })
          .then(() => deps.runtime.actions.ask({
            botId: call.botId,
            requestId: `bots.call:${call.id}:${delegationId}`,
            content: callPromptsRequest(request),
            entry: { kind: ENTRY.callRequest, data: { callId: call.id, text: request } },
          }, withAbortSignal(AbortSignal.any([signal, answerTimeout]), BACKGROUND_CONTEXT)))
          .finally(() => {
            work.isDone = true;
          });

        work.reply = match(result)
          .with({ status: 'answered' }, ({ text: answer }) => callCap(answer, CALL_SERVICE.replyMaxChars))
          .otherwise(() => null);

        const spoken = match(result)
          .with({ status: 'answered' }, ({ text: answer }) => deps.speech.queries.spoken(answer))
          .otherwise(() => '');

        match({ spoken, isLong: spoken.length > CALL_SERVICE.spokenMaxChars })
          .with({ spoken: '' }, () => callInstruct(callPromptsUnanswered(call.botName)))
          .with({ isLong: true }, () => {
            call.sideband.send({
              type: 'session.commentary.append',
              delegation_id: delegationId,
              content: callSpokenCut(spoken),
            });
            call.sideband.send({
              type: 'session.thinking.append',
              delegation_id: delegationId,
              content: callPromptsLonger,
            });
          })
          .otherwise(() => call.sideband.send({
            type: 'session.commentary.append',
            delegation_id: delegationId,
            content: spoken,
          }));
      });
  } catch (error) {
    match({ isEnded: signal.aborted, isSlow: answerTimeout.aborted })
      .with({ isEnded: true }, () => undefined)
      .with({ isSlow: true }, () => callInstruct(callPromptsSlow(call.botName)))
      .otherwise(() => {
        log.warn({
          tag: 'call',
          message: 'Delegated call request failed',
          callId: call.id,
          error,
        });
        callInstruct(callPromptsUnanswered(call.botName));
      });
  } finally {
    clearTimeout(working);
  }
}
