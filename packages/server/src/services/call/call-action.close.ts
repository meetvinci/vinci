import { match, P } from 'ts-pattern';
import { callActionEnd } from './call-action.end';
import { CALL_SERVICE } from './call.constants';
import type { CallRuntimeDeps } from '../../types/call.types';

export async function callActionClose(deps: CallRuntimeDeps) {
  deps.state.isClosing = true;

  const timer = setTimeout(() => deps.state.summaryAborts.abort(), CALL_SERVICE.closingSummaryMs);

  await match(deps.state.current)
    .with(P.nonNullable, (current) => callActionEnd(deps, { callId: current.id, reason: 'lost' }))
    .otherwise(() => undefined);
  await Promise.all(deps.state.summaries);
  clearTimeout(timer);
}
