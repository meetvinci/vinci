import { m } from '@repo/i18n/client';
import { match } from 'ts-pattern';
import { toolBlocks } from '../tool/tool.client';
import { TOOL_ACTIVITY_LABELS, TOOL_PEER_NAMES, TOOL_SUBAGENT } from '../tool/tool.constants';
import { toolActivityFriendly, toolInputText, toolPresentation, toolPreview, toolRunning } from '../tool/tool.utils';
import { CHAT } from './chat.constants';
import type * as ChatTypes from '../../types/chat.types';
import type * as UniversalTypes from '@repo/contracts/universal';

export function chatActivityMessage(messages: readonly ChatTypes.ChatMessage[]): ChatTypes.ChatMessage | undefined {
  const last = messages.at(-1);

  return messages.find((message) => message.id === CHAT.liveMessageId) ?? (last?.role === 'assistant' ? last : undefined);
}

export function chatActivityPreamble(content: readonly ChatTypes.ChatContentPart[], index: number): boolean {
  const part = content.at(index);
  const calls = content.slice(index + 1).filter((next) => next.type === 'toolCall');

  if (part?.type !== 'text' || calls.length === 0 || (part.textSignature?.includes(CHAT.finalAnswerPhase) ?? false)) {
    return false;
  }

  const text = part.text.trim();
  const isShort = text.length <= CHAT.preambleMaxLength && !text.includes('\n\n');
  const hasWorkAfter = calls.some((call) => !CHAT.activityReplyTools.has(call.name));

  return (part.textSignature?.includes(CHAT.commentaryPhase) ?? false) || (isShort && (hasWorkAfter || /(?:…|\.\.\.)$/u.test(text)));
}

export function chatActivityPeer<T extends Pick<ChatTypes.ChatActivityBot, 'id'>>(draft: ChatTypes.ChatMessage | undefined, bots: readonly T[]): T | undefined {
  const last = draft?.parts.filter((part) => part.type !== 'step-start').at(-1);

  return last?.type === 'dynamic-tool' && toolRunning(last) && TOOL_PEER_NAMES.has(last.toolName)
    ? bots.find((bot) => bot.id === toolInputText({ input: last.input, key: 'botId' }))
    : undefined;
}

export function chatActivityStartedAt(messages: readonly ChatTypes.ChatMessage[]): number | undefined {
  return [...messages].reverse().find((message) => message.role !== 'assistant')?.metadata?.createdAt;
}

export function chatActivitySteps(message: ChatTypes.ChatMessage): ChatTypes.ChatActivitySteps | null {
  const blocks = toolBlocks({ parts: message.parts });
  const steps = blocks.reduce((count, block) => count + (block.kind === 'reasoning' || block.kind === 'tools' ? block.parts.length : 0), 0);
  const failed = blocks.reduce((count, block) => count + (block.kind === 'tools' ? block.parts.filter((part) => part.state === 'output-error').length : 0), 0);
  const { startedAt, endedAt } = message.metadata ?? {};

  const hasAnswer = message.parts.some((part) => part.type === 'text');

  if (message.role !== 'assistant' || steps === 0 || !hasAnswer) {
    return null;
  }

  return { steps, failed, seconds: startedAt === undefined || endedAt === undefined ? null : Math.max(0, Math.round((endedAt - startedAt) / 1000)) };
}

export function chatActivityDetail({ draft, bots, canSeeSteps }: ChatTypes.ChatActivityDetailParams): string | null {
  const parts = draft?.parts.filter((part) => part.type !== 'step-start') ?? [];
  const last = parts.at(-1);
  const before = parts.at(-2);
  // SAFETY: without steps a person never reads the model's own words here (preambles, thinking headings, helper names), only fixed copy.
  const preamble = canSeeSteps && last?.type === 'dynamic-tool' && before?.type === 'reasoning' && Object.hasOwn(before.providerMetadata ?? {}, CHAT.preambleKey) ? chatActivityPlain(before.text) : null;

  const detail = match(last)
    .returnType<string | null>()
    .with({ type: 'dynamic-tool' }, (part) => {
      if (!toolRunning(part)) {
        return null;
      }

      if (preamble) {
        return preamble;
      }

      const peer = chatActivityPeer(draft, bots);

      if (peer) {
        return m.rooms_activity_detail_peer({ bot: peer.name });
      }

      if (part.toolName === TOOL_SUBAGENT) {
        const name = toolInputText({ input: part.input, key: 'name' });

        return name && canSeeSteps ? m.rooms_activity_detail_subagent({ name }) : m.rooms_activity_detail_subagent_anonymous();
      }

      if (!canSeeSteps) {
        return toolActivityFriendly(part);
      }

      const preview = toolPreview(part);
      const friendly = TOOL_ACTIVITY_LABELS.get(part.toolName);

      if (friendly) {
        return preview && friendly.detail ? friendly.detail(preview) : friendly.plain();
      }

      const { label } = toolPresentation(part);

      return preview ? m.rooms_activity_detail_tool({ tool: label, detail: preview }) : label;
    })
    .with({ type: 'reasoning' }, () => !canSeeSteps, () => null)
    .with({ type: 'reasoning' }, ({ text }) => [...text.matchAll(/\*\*([^*\n]{3,80})\*\*/gu)].at(-1)?.[1]?.trim() ?? text.split('\n').map(chatActivityPlain).filter(Boolean).at(-1) ?? null)
    .otherwise(() => null);

  return detail && detail.length > CHAT.activityDetailMaxLength ? `${detail.slice(0, CHAT.activityDetailMaxLength - 1).trimEnd()}…` : detail;
}

function chatActivityPlain(line: string) {
  return line.replace(/^\s*(?:#+|[-*>]|\d+\.)\s+/u, '').replace(/[*_`~]+/gu, '').replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1').trim();
}

export function chatActivityStepsLabel({ steps, failed, seconds }: ChatTypes.ChatActivitySteps): string {
  const total = steps === 1 ? m.rooms_activity_step() : m.rooms_activity_steps({ steps });
  const count = failed === 0 ? total : m.rooms_activity_steps_failed_of({ steps: total, failed: chatActivityFailedLabel(failed) });

  return seconds === null ? count : m.rooms_activity_steps_time({ steps: count, seconds });
}

export function chatActivityFailedLabel(failed: number): string {
  return failed === 1 ? m.rooms_activity_step_failed() : m.rooms_activity_steps_failed({ failed });
}

export function chatActivityWaitingOn(approvalCount: number, questionCount: number): ChatTypes.ChatActivityWait | undefined {
  if (approvalCount > 0) {
    return 'approval';
  }

  return questionCount > 0 ? 'question' : undefined;
}

export function chatActivity(state: UniversalTypes.ConversationState | undefined): ChatTypes.ChatActivity {
  const live = state?.live;
  const content = live?.generation?.message?.content ?? [];

  return match({ live, state })
    .returnType<ChatTypes.ChatActivity>()
    .when(() => chatActivityCompaction(state) === 'blocking', () => 'compacting')
    .when(() => (live?.tools ?? []).some((slot) => slot.status !== 'done'), () => 'working')
    .when(() => content.some((part) => part.type === 'text'), () => 'writing')
    .when(() => live?.run !== undefined, () => 'thinking')
    .when(() => chatActivityCompaction(state) === 'background', () => 'compacting')
    .when(() => (state?.inbox.items.length ?? 0) > 0, () => 'queued')
    .with({ state: { lastRun: { outcome: { status: 'failed' } } } }, () => 'failed')
    .otherwise(() => 'idle');
}

export function chatActivityCompaction(state: UniversalTypes.ConversationState | undefined): ChatTypes.ChatCompaction | undefined {
  return match(state?.live.compactions ?? [])
    .returnType<ChatTypes.ChatCompaction | undefined>()
    .with([], () => undefined)
    .otherwise((items) => (items.some((item) => item.blocking) ? 'blocking' : 'background'));
}
