import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { useRpc } from './use-rpc';

export function useBotCallAvailable() {
  const { rpc } = useRpc();
  const settings = useQuery(rpc.calls.settings.queryOptions());
  const isSupported = useSyncExternalStore(useBotCallAvailableSubscribe, useBotCallAvailableIsSupported, () => false);

  return isSupported && settings.data?.isAvailable === true;
}

function useBotCallAvailableSubscribe() {
  return () => undefined;
}

function useBotCallAvailableIsSupported() {
  return window.isSecureContext && Object.hasOwn(globalThis, 'RTCPeerConnection');
}
