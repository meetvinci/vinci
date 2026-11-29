import { Errors } from '@repo/errors/universal';
import { log } from '@repo/logger/server';
import { match, P } from 'ts-pattern';
import { callProviderMessage, callProviderSession } from '../../types/call.types';
import { CALL_SERVICE } from './call.constants';
import type * as CallTypes from '../../types/call.types';

export async function callDriverCreate({ apiKey, sdpOffer, instructions }: CallTypes.CallDriverCreateParams): Promise<CallTypes.CallDriverCreated> {
  const response = await fetch(CALL_SERVICE.sessionsUrl, {
    method: 'POST',
    headers: { 'authorization': `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      session: {
        model: CALL_SERVICE.model,
        instructions,
        audio: { output: { voice: CALL_SERVICE.voice } },
        delegation: { type: 'client', acknowledgement_delay_ms: CALL_SERVICE.acknowledgementDelayMs },
        store: false,
      },
      transport: { type: 'webrtc', sdp: sdpOffer },
    }),
    signal: AbortSignal.timeout(CALL_SERVICE.createTimeoutMs),
  }).catch((error: unknown) => {
    log.warn({
      tag: 'call',
      message: 'Call session request did not complete',
      error: error instanceof Error ? error.name : 'unknown',
    });
    throw new Errors.CALL_FAILED({ reason: 'failed' });
  });

  if (!response.ok) {
    await response.body?.cancel();
    log.warn({ tag: 'call', message: `Call provider answered ${String(response.status)}` });
    throw new Errors.CALL_FAILED({
      reason: match(response.status)
        .with(P.union(...CALL_SERVICE.rejectedStatuses), () => 'rejected' as const)
        .otherwise(() => 'failed' as const),
    });
  }

  const created = callProviderSession.safeParse(await response.json().catch(() => null));

  if (!created.success) {
    log.warn({ tag: 'call', message: 'Call provider answered without a session' });
    throw new Errors.CALL_FAILED({ reason: 'failed' });
  }

  return { sessionId: created.data.session.id, sdpAnswer: created.data.transport.sdp };
}

export async function callDriverAttach({ apiKey, sessionId, onEvent, onClose }: CallTypes.CallDriverAttachParams): Promise<CallTypes.CallSideband> {
  const socket = callDriverSocket(apiKey, sessionId);
  const listeners = new AbortController();
  const on = { signal: listeners.signal };

  const sideband: CallTypes.CallSideband = {
    send: (event) => match(socket.readyState)
      .with(WebSocket.OPEN, () => socket.send(callDriverEvent(event)))
      .otherwise(() => undefined),
    close: async () => {
      listeners.abort();

      await match(socket.readyState)
        .with(WebSocket.OPEN, () => callDriverClose(socket))
        .otherwise(() => callDriverEnd({ apiKey, sessionId }));
    },
  };

  socket.addEventListener('message', ({ data }) => {
    const text = String(data);

    match(CALL_SERVICE.audioEvent.test(text))
      .with(true, () => undefined)
      .with(false, () => match(callProviderMessage.safeParse(text).data)
        .with(P.nonNullable, onEvent)
        .otherwise(() => undefined))
      .exhaustive();
  }, on);

  socket.addEventListener('close', () => {
    listeners.abort();
    onClose();
  }, on);

  try {
    await callDriverOpen(socket);
  } catch (error) {
    listeners.abort();
    throw error;
  }

  return sideband;
}

export async function callDriverEnd({ apiKey, sessionId }: CallTypes.CallDriverEndParams) {
  await callDriverOpen(callDriverSocket(apiKey, sessionId))
    .then(callDriverClose)
    .catch(() => log.warn({ tag: 'call', message: 'Call session could not be closed at the provider' }));
}

function callDriverSocket(apiKey: string, sessionId: string): WebSocket {
  return Reflect.construct(WebSocket, [`${CALL_SERVICE.attachUrl}/${encodeURIComponent(sessionId)}/attach`, { headers: { authorization: `Bearer ${apiKey}` } }]);
}

function callDriverEvent(event: CallTypes.CallClientEvent) {
  return JSON.stringify({ ...event, event_id: `vinci_${crypto.randomUUID()}` });
}

function callDriverOpen(socket: WebSocket) {
  return new Promise<WebSocket>((resolve, reject) => {
    const settled = new AbortController();

    const callDriverFail = () => {
      settled.abort();
      log.warn({ tag: 'call', message: 'Call sideband connection failed' });
      reject(new Errors.CALL_FAILED({ reason: 'failed' }));
    };

    socket.addEventListener('open', () => {
      settled.abort();
      resolve(socket);
    }, { signal: settled.signal });
    socket.addEventListener('error', callDriverFail, { signal: settled.signal });
    socket.addEventListener('close', callDriverFail, { signal: settled.signal });
  });
}

async function callDriverClose(socket: WebSocket) {
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, CALL_SERVICE.closeTimeoutMs);

    const callDriverClosed = () => {
      clearTimeout(timer);
      resolve();
    };

    socket.addEventListener('close', callDriverClosed, { once: true });
    socket.addEventListener('message', ({ data }) => match(String(data).includes('"type":"session.closed"'))
      .with(true, callDriverClosed)
      .otherwise(() => undefined));
    socket.send(callDriverEvent({ type: 'session.close' }));
  });
  socket.close();
}
