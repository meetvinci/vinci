import { BACKGROUND_CONTEXT, withAbortSignal } from '@earendil-works/chord/context';
import { log } from '@repo/logger/server';
import { match } from 'ts-pattern';
import { callConsultDetails } from '../../types/call.types';
import { CALL_SERVICE } from './call.constants';
import { callApprovalKey, callApprovalSentence, callCap, callConversationKey, callEmit, callNoticeSpeak } from './call.utils';
import type * as CallTypes from '../../types/call.types';
import type { ConversationSubscription } from '../../types/conversation.types';
import type { ConversationState, NotificationState } from '@repo/contracts/universal';

export function callActionObserve(deps: CallTypes.CallServiceDeps, call: CallTypes.CallLive) {
  const context = withAbortSignal(call.aborts.signal, BACKGROUND_CONTEXT);
  const consulted = new Map<string, CallTypes.CallConsulted>();
  let pending: NotificationState['pending'] = [];
  let toolKey = '';

  const callObserveFollow = <T extends object>(watching: Promise<ConversationSubscription<T>>, onState: CallTypes.CallWatchListener<T>) => {
    const following = watching.then((watch) => {
      const { value } = watch.state;

      if (value !== undefined) {
        onState(value);
      }

      return { watch, unsubscribe: watch.state.subscribe(onState) };
    });

    return () => void following.then(async ({ watch, unsubscribe }) => {
      unsubscribe();
      await watch.stop();
    }).catch((error: unknown) => log.warn({
      tag: 'call',
      message: 'Call activity could not be watched',
      error,
    }));
  };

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

  const callObserveWork = (botId: string, { live }: ConversationState) => {
    const work = call.requests.find(({ isDone }) => !isDone);

    if (!work) {
      return;
    }

    for (const slot of live.tools ?? []) {
      const key = `${botId}:${slot.callId}`;
      const output = callCap(slot.output ?? '', CALL_SERVICE.toolOutputMaxChars) || null;
      const consultedId = slot.name === CALL_SERVICE.consultTool ? callConsultDetails.safeParse(slot.details).data?.recipientId ?? null : null;
      const used = call.requests.flatMap(({ tools }) => tools).find((tool) => tool.key === key);

      match(used)
        .with(undefined, () => {
          if (work.tools.length < CALL_SERVICE.requestMaxTools) {
            work.tools.push({
              key,
              botId,
              name: slot.name,
              consultedId,
              output,
            });
          }
        })
        .otherwise((tool) => {
          tool.consultedId = consultedId ?? tool.consultedId;
          tool.output = output ?? tool.output;
        });
    }
  };

  const callObserveIsFresh = (botId: string, conversationId: number, approvalId: number) => (
    (botId === call.botId || consulted.has(callConversationKey(botId, conversationId))) && !call.approvals.has(callApprovalKey(botId, approvalId))
  );

  const callObserveApprovals = async () => {
    const askers = new Set(pending.flatMap(({ kind, botId, conversationId, taskId }) => (
      kind === 'approval' && taskId !== undefined && callObserveIsFresh(botId, conversationId, taskId) ? [botId] : []
    )));

    if (askers.size === 0 || call.aborts.signal.aborted) {
      return;
    }

    const asked = await Promise.all([...askers].map(async (botId) => ({
      botId,
      approvals: await deps.conversation.queries.approvals({ botId }),
      botName: botId === call.botId ? call.botName : (await deps.bots.queries.get({ botId })).name,
    })));

    for (const { botId, approvals, botName } of asked) {
      for (const approval of approvals.filter(({ id, conversationId }) => callObserveIsFresh(botId, conversationId, id))) {
        const key = callApprovalKey(botId, approval.id);

        call.requests.find(({ isDone }) => !isDone)?.approvals.push(key);
        call.approvals.set(key, {
          botId,
          botName,
          sentence: callApprovalSentence(approval.action),
          isSpoken: false,
          isApproved: null,
        });
        callEmit(call, {
          type: 'approval',
          approval,
          botName,
        });
        setTimeout(() => callNoticeSpeak(call, key), CALL_SERVICE.noticeWaitMs);
      }
    }
  };

  const callObserveRefresh = () => {
    void callObserveApprovals().catch((error: unknown) => log.warn({
      tag: 'call',
      message: 'Call approvals could not be read',
      error,
    }));
  };

  const callObserveForget = (key: string) => {
    consulted.get(key)?.stop();
    consulted.delete(key);

    for (const [child, { askerKey }] of consulted) {
      if (askerKey === key) {
        callObserveForget(child);
      }
    }
  };

  const callObserveConsults = (askerKey: string, { live }: ConversationState) => {
    if (call.aborts.signal.aborted || (askerKey !== '' && !consulted.has(askerKey))) {
      return;
    }

    const asks = new Map((live.tools ?? [])
      .filter(({ name, status }) => name === CALL_SERVICE.consultTool && status !== 'done')
      .flatMap(({ details }) => match(callConsultDetails.safeParse(details))
        .with({ success: true }, ({ data }) => [[callConversationKey(data.recipientId, data.recipientConversationId), data] as const])
        .otherwise(() => [])));

    for (const [key, consult] of consulted) {
      if (consult.askerKey === askerKey && !asks.has(key)) {
        callObserveForget(key);
      }
    }

    const added = [...asks].filter(([key]) => !consulted.has(key));

    for (const [key, { recipientId, recipientConversationId }] of added) {
      consulted.set(key, {
        askerKey,
        stop: callObserveFollow(
          deps.runtime.watch({ botId: recipientId, conversationId: recipientConversationId }, context),
          (state) => {
            callObserveWork(recipientId, state);
            callObserveConsults(key, state);
          },
        ),
      });
    }

    if (added.length > 0) {
      callObserveRefresh();
    }
  };

  const stops = [
    callObserveFollow(deps.runtime.watch({ botId: call.botId }, context), (state) => {
      callObserveTools(state);
      callObserveWork(call.botId, state);
      callObserveConsults('', state);
    }),
    callObserveFollow(deps.runtime.watchNotifications(context), (state) => {
      pending = state.pending;
      callObserveRefresh();
    }),
  ];

  const callObserveStop = () => {
    stops.forEach((stop) => stop());
    [...consulted.keys()].forEach(callObserveForget);
  };

  match(call.aborts.signal.aborted)
    .with(true, callObserveStop)
    .with(false, () => call.aborts.signal.addEventListener('abort', callObserveStop, { once: true }))
    .exhaustive();
}
