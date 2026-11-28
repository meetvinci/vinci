import { match } from 'ts-pattern';
import { collaborationAnswer } from '../collaboration/collaboration.utils';
import { runtimeActionSubmit } from './runtime-action.submit';
import type * as RuntimeTypes from '../../types/runtime.types';

export async function runtimeActionAsk(
  deps: RuntimeTypes.RuntimeServiceDeps,
  params: RuntimeTypes.RuntimeAskParams & RuntimeTypes.RuntimeContextInput,
): Promise<RuntimeTypes.RuntimeAskResult> {
  const submission = await runtimeActionSubmit(deps, { ...params, whenBusy: 'followUp' });
  const settled = await submission.wait(params.context);

  return match(settled)
    .with({ status: 'done', type: 'input' }, async ({ answer }) => ({
      status: 'answered' as const,
      text: await deps.harness.commit((tx) => collaborationAnswer(tx, answer), params.context),
    }))
    .with({ status: 'unanswered' }, ({ reason }) => ({ status: 'unanswered' as const, reason }))
    .otherwise(() => ({ status: 'unanswered' as const, reason: 'No answer was produced.' }));
}
