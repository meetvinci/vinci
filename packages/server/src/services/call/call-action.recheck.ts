import { match, P } from 'ts-pattern';
import { callActionEnd } from './call-action.end';
import { callQuerySettings } from './call-query.settings';
import type { CallRuntimeDeps } from '../../types/call.types';

export async function callActionRecheck(deps: CallRuntimeDeps) {
  const { current } = deps.state;

  if (!current) {
    return;
  }

  await match(await callQuerySettings(deps))
    .with({ isAvailable: false }, () => callActionEnd(deps, { callId: current.id, reason: 'disabled' }))
    .with({ isAvailable: P.boolean }, () => undefined)
    .exhaustive();
}
