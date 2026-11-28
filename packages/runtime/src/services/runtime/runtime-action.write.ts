import { runtimeQueryConversation } from './runtime-query.conversation';
import type * as RuntimeTypes from '../../types/runtime.types';

export async function runtimeActionWrite(
  deps: RuntimeTypes.RuntimeServiceDeps,
  { botId, requestId, entry, context }: RuntimeTypes.RuntimeWriteParams & RuntimeTypes.RuntimeContextInput,
) {
  const conversation = await runtimeQueryConversation(deps, { botId, context });

  await conversation.submit({
    type: 'write',
    requestId,
    entry,
  }, context);
}
