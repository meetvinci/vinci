import { match, P } from 'ts-pattern';
import { callActionClose } from './call-action.close';
import { callActionConfigure } from './call-action.configure';
import { callActionEnd } from './call-action.end';
import { callActionNotice } from './call-action.notice';
import { callActionStart } from './call-action.start';
import { callQuerySettings } from './call-query.settings';
import { callQueryWatch } from './call-query.watch';
import type { CallServiceDeps, CallState, CallWatchParams } from '../../types/call.types';
import type * as UniversalTypes from '@repo/contracts/universal';

export function makeCallService(serviceDeps: CallServiceDeps) {
  const state: CallState = { current: null, isStarting: false, isClosing: false, summaries: new Set(), summaryAborts: new AbortController() };
  const deps = { ...serviceDeps, state };

  serviceDeps.conversation.onAnswer(({ botId, id, approved }) => match(state.current)
    .with({ botId }, (current) => match(current.approvals.get(id))
      .with(P.nonNullable, (approval) => {
        approval.isApproved = approved;
      })
      .otherwise(() => undefined))
    .otherwise(() => undefined));

  serviceDeps.transcription.onKeyChange((isConfigured) => match({ isConfigured, current: state.current })
    .with({ isConfigured: false, current: P.nonNullable }, ({ current }) => void callActionEnd(deps, { callId: current.id, reason: 'disabled' }))
    .otherwise(() => undefined));

  return {
    actions: {
      configure: (params: UniversalTypes.CallConfigureInput) => callActionConfigure(deps, params),
      start: (params: UniversalTypes.CallStartInput) => callActionStart(deps, params),
      notice: (params: UniversalTypes.CallNoticeInput) => callActionNotice(deps, params),
      end: ({ callId }: UniversalTypes.CallTarget) => callActionEnd(deps, { callId, reason: 'hangup' }),
      close: () => callActionClose(deps),
    },
    queries: {
      settings: () => callQuerySettings(deps),
      watch: (params: CallWatchParams) => callQueryWatch(deps, params),
    },
  };
}

export type CallService = ReturnType<typeof makeCallService>;
