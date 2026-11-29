import { defineTask } from '@earendil-works/pi-durable';
import { match, P } from 'ts-pattern';
import { runtimeBotConversations } from '../runtime/runtime.constants';
import { collaborationActionDeliver } from './collaboration-action.deliver';
import { collaborationActionExchange } from './collaboration-action.exchange';
import { COLLABORATION } from './collaboration.constants';
import { collaborationFailureNote, collaborationReport } from './collaboration.utils';
import type * as CollaborationTypes from '../../types/collaboration.types';

export function collaborationDeliveryTask({ directory }: Pick<CollaborationTypes.CollaborationDeps, 'directory'>) {
  return defineTask<CollaborationTypes.CollaborationDeliveryInput, CollaborationTypes.CollaborationDeliveryState, CollaborationTypes.CollaborationResult>({
    name: COLLABORATION.delivery,
    version: 1,
    initial: () => ({ phase: 'deliver' }),
    phases: {
      deliver: async (task, api, context) => {
        const input = task.input;
        const store = await directory.harness(input.recipientId).catch(() => null);

        const main = await store?.snapshot(runtimeBotConversations, input.recipientId, context);
        const isMain = main?.conversationId === input.recipientConversationId;

        const result = await match(store)
          .with(P.nonNullable, (harness) => collaborationActionDeliver({ harness }, {
            taskId: task.id,
            input,
            isMain,
            context,
          }))
          .otherwise(() => ({ status: 'unanswered' as const, reason: 'Recipient bot is unavailable.' }));

        await match({
          store,
          mainConversationId: main?.conversationId,
          isMain,
        })
          .with({
            store: P.nonNullable,
            mainConversationId: P.nonNullable,
            isMain: false,
          }, ({ store: harness, mainConversationId }) => (
            collaborationActionExchange({ harness }, {
              taskId: task.id,
              input,
              result,
              mainConversationId,
              context,
            })
          ))
          .otherwise(() => undefined);

        await api.commit(() => match(input.mode)
          .with('ask', () => ({ status: 'terminal' as const, outcome: { status: 'completed' as const, result } }))
          .with('send', () => {
            const report = match(result)
              .with({ status: 'answered' }, ({ text }) => collaborationReport({ ...input, isMain }, text))
              .with({ status: 'unanswered', reason: 'aborted' }, () => null)
              .with({ status: 'unanswered' }, ({ reason }) => collaborationFailureNote(input.recipientName, reason))
              .exhaustive();

            return { status: 'running' as const, checkpoint: { phase: 'report' as const, result, report } };
          })
          .exhaustive(), context);
      },
      report: async (task, api, context) => {
        const { result, report: text } = task.state.checkpoint;

        await match(text)
          .with(P.string, async (answer) => {
            const sender = await api.conversation(api.conversationId, context);
            await sender?.submit({
              type: 'input',
              content: answer,
              whenBusy: 'followUp',
              requestId: `bots.reply:${task.input.requestId}`,
              entry: { kind: COLLABORATION.reply,
                data: {
                  fromBotId: task.input.recipientId,
                  toBotId: task.input.senderId,
                  deliveryId: task.id,
                  hops: task.input.hops,
                  result,
                } },
            }, context);
          })
          .otherwise(() => undefined);

        await api.commit(() => ({ status: 'terminal', outcome: { status: 'completed', result } }), context);
      },
    },
    abort: (_task, api, context) => api.commit(() => ({ status: 'terminal', outcome: { status: 'aborted' } }), context),
  });
}
