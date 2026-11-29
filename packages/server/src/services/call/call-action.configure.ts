import { match, P } from 'ts-pattern';
import { callActionEnd } from './call-action.end';
import { callQuerySettings } from './call-query.settings';
import { CALL_SERVICE } from './call.constants';
import type { CallRuntimeDeps } from '../../types/call.types';
import type { CallConfigureInput } from '@repo/contracts/universal';

export async function callActionConfigure(deps: CallRuntimeDeps, { isAllowed, maxMinutes, dailyMinutes, voice }: CallConfigureInput) {
  const records = [
    { key: CALL_SERVICE.allowedSetting, value: isAllowed },
    { key: CALL_SERVICE.maxMinutesSetting, value: maxMinutes },
    { key: CALL_SERVICE.dailyMinutesSetting, value: dailyMinutes },
    { key: CALL_SERVICE.voiceSetting, value: voice },
  ].flatMap(({ key, value }) => (value === undefined ? [] : [{ key, value: String(value) }]));

  await deps.settings.actions.set({ records });

  await match({ isAllowed, current: deps.state.current })
    .with({ isAllowed: false, current: P.nonNullable }, ({ current }) => callActionEnd(deps, { callId: current.id, reason: 'disabled' }))
    .otherwise(() => undefined);

  return callQuerySettings(deps);
}
