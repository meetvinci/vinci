import type { ConversationAnswerDeps, ConversationApproveParams } from '../../types/conversation.types';

export async function conversationActionApprove(
  { runtime, bots, tools, answers }: ConversationAnswerDeps,
  { always = false, ...params }: ConversationApproveParams,
) {
  await bots.queries.get({ botId: params.botId });

  const approvals = always && params.approved ? await runtime.queries.approvals({ botId: params.botId }) : [];
  const approval = approvals.find((item) => item.id === params.id);
  const result = await runtime.actions.approve(params);

  if (result.accepted && approval) {
    await tools.actions.allow({ botId: params.botId, toolName: approval.toolName });
  }

  for (const notify of result.accepted ? answers : []) {
    notify({
      botId: params.botId,
      id: params.id,
      approved: params.approved,
    });
  }

  return result;
}
