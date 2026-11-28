import { match } from 'ts-pattern';
import { callNoticeSpeak } from './call.utils';
import type { CallRuntimeDeps } from '../../types/call.types';
import type { CallNoticeInput, CallNoticeResult } from '@repo/contracts/universal';

export function callActionNotice({ state }: CallRuntimeDeps, { callId, approvalId, sentence }: CallNoticeInput): CallNoticeResult {
  return match(state.current)
    .with({ id: callId }, (call) => ({ isSpoken: callNoticeSpeak(call, approvalId, sentence) }))
    .otherwise(() => ({ isSpoken: false }));
}
