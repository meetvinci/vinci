import { ENTRY } from '@repo/contracts/universal';
import { match, P } from 'ts-pattern';
import { callPromptsSummary, callPromptsSummaryNote, callPromptsSummarySystem } from './call.prompts';
import { callApprovalKey, callApprovalOutcome, callLanguage, callTranscript } from './call.utils';
import type { CallServiceDeps, CallSummarizeParams } from '../../types/call.types';
import type { ModelSelection } from '@repo/contracts/universal';

export async function callActionSummarize({ bots, conversation, providers, runtime }: CallServiceDeps, { call, seconds, signal }: CallSummarizeParams) {
  if (!call.lines.some(({ speaker, text }) => speaker === 'person' && text.trim())) {
    return;
  }

  const bot = await bots.queries.get({ botId: call.botId });
  const minutes = Math.max(1, Math.round(seconds / 60));

  const askers = new Set([call.botId, ...[...call.approvals.values()].map(({ botId }) => botId)]);

  const waiting = new Set((await Promise.all([...askers].map((botId) => conversation.queries.approvals({ botId })
    .then((approvals) => approvals.map(({ id }) => callApprovalKey(botId, id)), () => [])))).flat());

  const outcomes = [...call.approvals].map(([key, { botId, botName, sentence, isApproved }]) => {
    const asker = botId === call.botId ? '' : `${botName}, which ${call.botName} asked for help: `;

    return `${asker}${sentence}: ${callApprovalOutcome({ isApproved, isWaiting: waiting.has(key) })}`;
  });

  const prompt = callPromptsSummary({
    transcript: callTranscript(call.lines, call.botName),
    minutes,
    language: callLanguage(call.locale),
    approvals: outcomes,
  });

  const callSummaryGenerate = (model: ModelSelection) => providers.actions.generate({
    provider: model.modelProvider,
    modelId: model.modelId,
    thinkingLevel: model.thinkingLevel,
    systemPrompt: callPromptsSummarySystem(bot.name),
    prompt,
    signal,
  });

  const text = await callSummaryGenerate(bot) ?? await match(bot.fallbackModel)
    .with(P.nonNullable, callSummaryGenerate)
    .otherwise(() => null);

  await runtime.actions.write({
    botId: call.botId,
    requestId: `bots.call-summary:${call.id}`,
    entry: { kind: ENTRY.callSummary, data: { callId: call.id, startedAt: call.startedAt, durationSeconds: seconds, text } },
  });

  await match(text)
    .with(P.string, (summary) => runtime.actions.write({
      botId: call.botId,
      requestId: `bots.call-note:${call.id}`,
      entry: {
        kind: ENTRY.callNote,
        data: { callId: call.id },
        model: [{ role: 'user', content: callPromptsSummaryNote({ text: summary, minutes }), timestamp: Date.now() }],
      },
    }))
    .otherwise(() => undefined);
}
