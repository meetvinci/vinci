import { log } from '@repo/logger/server';
import { match } from 'ts-pattern';
import { COLLABORATION } from './collaboration.constants';
import type * as CollaborationTypes from '../../types/collaboration.types';

export async function collaborationActionExchange(
  { harness }: CollaborationTypes.CollaborationHarnessDeps,
  { taskId, input, result, mainConversationId, context }: CollaborationTypes.CollaborationExchangeParams,
) {
  const collaborationExchangeText = (text: string) => text.slice(0, COLLABORATION.exchangeTextChars);

  await harness.conversation(mainConversationId, context).then((main) => main?.submit({
    type: 'write',
    requestId: `bots.exchange:${input.requestId}`,
    entry: { kind: COLLABORATION.exchange,
      data: {
        fromBotId: input.senderId,
        toBotId: input.recipientId,
        deliveryId: taskId,
        conversationId: input.recipientConversationId,
        request: collaborationExchangeText(input.message),
        ...match(result)
          .with({ status: 'answered' }, ({ text }) => ({ answer: collaborationExchangeText(text) }))
          .with({ status: 'unanswered' }, ({ reason }) => ({ answer: null, reason }))
          .exhaustive(),
      } },
  }, context)).catch((error: unknown) => log.warn({
    tag: 'collaboration',
    message: 'The bot exchange was not shown in the recipient chat',
    deliveryId: taskId,
    error,
  }));
}
