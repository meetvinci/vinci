import { BACKGROUND_CONTEXT, withAbortSignal } from '@earendil-works/chord/context';
import { log } from '@repo/logger/server';
import { match, P } from 'ts-pattern';
import { CALL_SERVICE } from './call.constants';
import { callApprovalSentence, callEmit, callNoticeSpeak } from './call.utils';
import type { CallLive, CallServiceDeps } from '../../types/call.types';
import type { ConversationState, NotificationState } from '@repo/contracts/universal';

export async function callActionObserve(deps: CallServiceDeps, call: CallLive) {
  const context = withAbortSignal(call.aborts.signal, BACKGROUND_CONTEXT);
  let toolKey = '';

  const callObserveTools = ({ live }: ConversationState) => {
    const slot = (live.tools ?? []).filter(({ status }) => status !== 'done').at(-1);
    const key = slot?.callId ?? '';

    match(key === toolKey)
      .with(true, () => undefined)
      .with(false, () => {
        toolKey = key;
        callEmit(call, { type: 'activity', tool: slot ? { toolName: slot.name, toolCallId: slot.callId } : null });
      })
      .exhaustive();
  };

  const callObserveApprovals = async ({ pending }: NotificationState) => {
    const fresh = pending.some((item) => item.kind === 'approval' && item.botId === call.botId && item.taskId !== undefined && !call.approvals.has(item.taskId));

    if (!fresh || call.aborts.signal.aborted) {
      return;
    }

    const approvals = await deps.conversation.queries.approvals({ botId: call.botId });

    for (const approval of approvals.filter(({ id }) => !call.approvals.has(id))) {
      call.approvals.set(approval.id, {
        sentence: callApprovalSentence(approval.action),
        isSpoken: false,
        isApproved: null,
      });
      callEmit(call, { type: 'approval', approval });
      setTimeout(() => callNoticeSpeak(call, approval.id), CALL_SERVICE.noticeWaitMs);
    }
  };

  const callObserveNotify = (state: NotificationState) => {
    void callObserveApprovals(state).catch((error: unknown) => log.warn({
      tag: 'call',
      message: 'Call approvals could not be read',
      error,
    }));
  };

  const watches = await Promise.allSettled([
    deps.runtime.watch({ botId: call.botId }, context).then((watch) => ({ watch, stop: watch.state.subscribe(callObserveTools) })),
    deps.runtime.watchNotifications(context).then((watch) => {
      callObserveNotify(watch.state.value);

      return { watch, stop: watch.state.subscribe(callObserveNotify) };
    }),
  ]);

  const callObserveStop = () => Promise.all(watches.map(async (settled) => match(settled)
    .with({ status: 'fulfilled' }, async ({ value }) => {
      value.stop();
      await value.watch.stop();
    })
    .with({ status: 'rejected', reason: P.select() }, (error) => log.warn({
      tag: 'call',
      message: 'Call activity could not be watched',
      error,
    }))
    .exhaustive()));

  match(call.aborts.signal.aborted)
    .with(true, () => void callObserveStop())
    .with(false, () => call.aborts.signal.addEventListener('abort', () => void callObserveStop(), { once: true }))
    .exhaustive();
}
