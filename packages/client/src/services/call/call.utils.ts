import { ORPCError } from '@orpc/client';
import { match, P } from 'ts-pattern';
import { TOOL_PREVIEW_KEYS } from '../tool/tool.constants';
import { toolActivityFriendly, toolApprovalSentence, toolInputText } from '../tool/tool.utils';
import { CALL_CLIENT } from './call.constants';
import type { CallProblem, CallState } from '../../types/call.types';
import type { CallEndReason, CallEvent, ToolApproval } from '@repo/contracts/universal';

export const CALL_STATE_START: CallState = {
  phase: 'starting',
  reason: null,
  problem: null,
  liveAt: null,
  endedAt: null,
  captions: [],
  activity: null,
  approvals: [],
  secondsLeft: null,
};

export function callApply(state: CallState, event: CallEvent, now: number): CallState {
  return match(event)
    .with({ type: 'state', state: 'connecting' }, () => ({ ...state, phase: 'connecting' as const }))
    .with({ type: 'state', state: 'live' }, () => ({ ...state, phase: 'live' as const, liveAt: state.liveAt ?? now }))
    .with({ type: 'state', state: 'ended' }, ({ reason, durationSeconds }) => callEnded(state, reason ?? 'hangup', callEndedAt(state, durationSeconds, now)))
    .with({ type: 'caption' }, ({ speaker, text }) => {
      const last = state.captions.at(-1);

      const captions = last?.speaker === speaker
        ? [...state.captions.slice(0, -1), { ...last, text }]
        : [...state.captions, { id: (last?.id ?? 0) + 1, speaker, text }];

      return { ...state, captions: captions.slice(-CALL_CLIENT.captionLines) };
    })
    .with({ type: 'activity' }, ({ tool }) => ({ ...state, activity: tool ? toolActivityFriendly(tool) : null }))
    .with({ type: 'approval' }, ({ approval, botName }) => ({
      ...state,
      approvals: [
        ...state.approvals.filter((item) => item.approval.botId !== approval.botId || item.approval.id !== approval.id),
        { approval, botName, seenAt: now },
      ],
    }))
    .with({ type: 'warning' }, ({ secondsLeft }) => ({ ...state, secondsLeft }))
    .exhaustive();
}

export function callEnded(state: CallState, reason: CallEndReason, now: number): CallState {
  return state.phase === 'ended' ? state : { ...state, phase: 'ended', reason, activity: null, endedAt: now };
}

export function callEndedAt({ liveAt }: CallState, durationSeconds: number | undefined, now: number) {
  return liveAt !== null && durationSeconds !== undefined ? liveAt + durationSeconds * 1000 : now;
}

export function callNoticeSentence(approval: ToolApproval) {
  const sentence = toolApprovalSentence(approval);
  const detail = TOOL_PREVIEW_KEYS.map((key) => toolInputText({ input: approval.arguments, key })).find(Boolean)?.split('\n')[0]?.slice(0, CALL_CLIENT.noticeDetailChars);

  return detail && !sentence.includes(detail) ? `${sentence}: ${detail}` : sentence;
}

export function callDurationEnded(state: CallState, durationSeconds: number | null): CallState {
  return state.phase === 'ended' && state.liveAt !== null && durationSeconds !== null ? { ...state, endedAt: state.liveAt + durationSeconds * 1000 } : state;
}

export function callProblem(error: Error): CallProblem {
  return match(error)
    .with(P.instanceOf(ORPCError), (failure) => match(failure.code)
      .with('CALL_BUSY', () => 'busy' as const)
      .with('CALL_LIMIT_REACHED', () => 'limit' as const)
      .with('CALL_NOT_AVAILABLE', () => 'unavailable' as const)
      .otherwise(() => 'failed' as const))
    .with({ name: P.union('NotAllowedError', 'SecurityError') }, () => 'denied' as const)
    .with({ name: P.union('NotFoundError', 'OverconstrainedError') }, () => 'no_microphone' as const)
    .with({ name: P.union('NotReadableError', 'AbortError') }, () => 'microphone_failed' as const)
    .otherwise(() => 'failed' as const);
}

export function callClock(seconds: number): string {
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}
