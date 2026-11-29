import { Errors } from '@repo/errors/universal';
import { match } from 'ts-pattern';
import { callListen } from './call.utils';
import type { CallRuntimeDeps, CallWatchListening, CallWatchParams } from '../../types/call.types';
import type { CallEvent } from '@repo/contracts/universal';

export async function* callQueryWatch({ state }: CallRuntimeDeps, { callId, signal }: CallWatchParams): AsyncGenerator<CallEvent> {
  const call = state.current;

  if (call?.id !== callId) {
    throw new Errors.NOT_FOUND({ resource: 'call', resourceId: callId });
  }

  const listening: CallWatchListening = { isClosed: false };

  const stream = new ReadableStream<CallEvent>({
    start: (controller) => {
      const callWatchClose = () => {
        listening.stop?.();
        match(listening.isClosed)
          .with(true, () => undefined)
          .with(false, () => {
            listening.isClosed = true;
            controller.close();
          })
          .exhaustive();
      };

      listening.stop = callListen(call, (event) => {
        controller.enqueue(event);
        match(event)
          .with({ type: 'state', state: 'ended' }, callWatchClose)
          .otherwise(() => undefined);
      });

      controller.enqueue({ type: 'state', state: 'live' });
      signal?.addEventListener('abort', callWatchClose, { once: true });
    },
    cancel: () => listening.stop?.(),
  });

  yield* stream;
}
