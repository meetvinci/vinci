import { getLocale } from '@repo/i18n/client';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { match, P } from 'ts-pattern';
import { CALL_CLIENT } from '../services/call/call.constants';
import { CALL_STATE_START, callApply, callDurationEnded, callEnded, callEndedAt, callNoticeSentence, callProblem } from '../services/call/call.utils';
import { useRpc } from './use-rpc';
import type { CallSession, CallState } from '../types/call.types';
import type { CallEndReason, CallEvent } from '@repo/contracts/universal';

export function useBotCall(botId: string) {
  const { rpc, client } = useRpc();
  const queryClient = useQueryClient();
  const [state, setState] = useState<CallState>(CALL_STATE_START);
  const askers = [...new Set([botId, ...state.approvals.map(({ approval }) => approval.botId)])];
  const pending = useQueries({ queries: askers.map((asker) => rpc.tools.pending.queryOptions({ input: { botId: asker } })) });
  const [isMuted, setIsMuted] = useState(false);
  const [heardAt, setHeardAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const session = useRef<CallSession | null>(null);
  const level = useRef<AnalyserNode | null>(null);

  const close = (current: CallSession) => {
    current.controller.abort();
    current.stream?.getTracks().forEach((track) => track.stop());
    current.peer?.close();
    current.audio.srcObject = null;
    void current.meter.close().catch(() => undefined);

    clearTimeout(current.lostTimer ?? undefined);

    if (current.callId) {
      void client.calls.end({ callId: current.callId })
        .then(({ durationSeconds }) => setState((previous) => callDurationEnded(previous, durationSeconds)))
        .catch(() => undefined);
    }

    if (session.current === current) {
      session.current = null;
      level.current = null;
    }
  };

  const finish = (current: CallSession, reason: CallEndReason) => {
    if (session.current !== current) {
      return;
    }

    close(current);
    setState((previous) => callEnded(previous, reason, Date.now()));
  };

  const apply = (current: CallSession, event: CallEvent) => {
    if (session.current !== current) {
      return;
    }

    if (event.type === 'approval') {
      void queryClient.invalidateQueries({ queryKey: rpc.tools.pending.key() });
    }

    if (event.type === 'state' && event.state === 'ended') {
      current.callId = null;
      close(current);
      setState((previous) => callEnded(previous, event.reason ?? 'hangup', callEndedAt(previous, event.durationSeconds, Date.now())));

      return;
    }

    if (event.type === 'approval' && current.callId) {
      void client.calls.notice({
        callId: current.callId,
        botId: event.approval.botId,
        approvalId: event.approval.id,
        sentence: callNoticeSentence(event.approval),
      }).catch(() => undefined);
    }

    setState((previous) => callApply(previous, event, Date.now()));
  };

  const watch = async (current: CallSession, callId: string) => {
    await client.calls.watch({ callId }, { signal: current.controller.signal })
      .then(async (events) => {
        for await (const event of events) {
          apply(current, event);
        }
      })
      .catch(() => undefined);
    finish(current, 'lost');
  };

  const onConnection = (current: CallSession, peer: RTCPeerConnection) => {
    match(peer.connectionState)
      .with('failed', 'closed', () => finish(current, 'lost'))
      .with('disconnected', () => {
        current.lostTimer ??= setTimeout(() => finish(current, 'lost'), CALL_CLIENT.lostGraceMs);
      })
      .otherwise(() => {
        clearTimeout(current.lostTimer ?? undefined);
        current.lostTimer = null;
      });
  };

  const start = async (current: CallSession, replace: boolean) => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });

    current.stream = stream;

    if (session.current !== current) {
      close(current);

      return;
    }

    const peer = new RTCPeerConnection();

    current.peer = peer;
    stream.getAudioTracks().forEach((track) => peer.addTransceiver(track, { direction: 'sendrecv', streams: [stream] }));
    peer.createDataChannel(CALL_CLIENT.channel);
    peer.addEventListener('track', (event) => {
      const remote = event.streams[0] ?? new MediaStream([event.track]);
      const analyser = current.meter.createAnalyser();

      analyser.fftSize = CALL_CLIENT.level.fftSize;
      current.meter.createMediaStreamSource(remote).connect(analyser);
      level.current = analyser;
      current.audio.srcObject = remote;
      void current.audio.play().catch(() => undefined);
    });
    peer.addEventListener('connectionstatechange', () => onConnection(current, peer));

    const offer = await peer.createOffer();

    await peer.setLocalDescription(offer);

    const started = await client.calls.start({
      botId,
      sdpOffer: offer.sdp ?? '',
      replace,
      locale: getLocale(),
    }, { signal: current.controller.signal });

    if (session.current !== current) {
      void client.calls.end({ callId: started.callId }).catch(() => undefined);

      return;
    }

    current.callId = started.callId;
    await peer.setRemoteDescription({ type: 'answer', sdp: started.sdpAnswer });
    void current.meter.resume();
    void watch(current, started.callId);
  };

  const connect = (replace: boolean) => {
    if (session.current) {
      close(session.current);
    }

    const current: CallSession = {
      controller: new AbortController(),
      stream: null,
      peer: null,
      audio: new Audio(),
      meter: new AudioContext(),
      callId: null,
      lostTimer: null,
    };

    session.current = current;
    start(current, replace)
      .then(() => {
        if (session.current === current) {
          setState((previous) => ({ ...previous, phase: previous.phase === 'starting' ? 'connecting' : previous.phase }));
        }
      })
      .catch((error: unknown) => {
        if (session.current !== current) {
          return;
        }

        close(current);
        setState((previous) => ({
          ...callEnded(previous, 'failed', Date.now()),
          problem: match(error)
            .with(P.instanceOf(Error), callProblem)
            .otherwise(() => 'failed' as const),
        }));
      });
  };

  const toggleMute = () => {
    const next = !isMuted;

    session.current?.stream?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
    setIsMuted(next);
  };

  const end = () => {
    const current = session.current;

    if (current) {
      finish(current, 'hangup');
    }
  };

  const tick = useEffectEvent(() => {
    setNow(Date.now());
    const analyser = level.current;

    if (!analyser) {
      return;
    }

    const samples = new Float32Array(analyser.fftSize);

    analyser.getFloatTimeDomainData(samples);
    const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);

    if (rms > CALL_CLIENT.level.threshold) {
      setHeardAt(Date.now());
    }
  });

  const restart = (replace: boolean) => {
    setState(CALL_STATE_START);
    setIsMuted(false);
    connect(replace);
  };

  const release = useEffectEvent(() => {
    if (session.current) {
      close(session.current);
    }
  });

  const begin = useEffectEvent(() => connect(false));

  useEffect(() => {
    if (state.phase === 'ended') {
      return undefined;
    }

    const timer = setInterval(tick, CALL_CLIENT.tickMs);

    return () => clearInterval(timer);
  }, [state.phase]);

  useEffect(() => {
    const listener = () => release();

    begin();
    window.addEventListener('pagehide', listener);

    return () => {
      window.removeEventListener('pagehide', listener);
      release();
    };
  }, [botId]);

  const endedOrNow = state.endedAt ?? now;

  return {
    state,
    approvals: state.approvals.filter(({ approval, seenAt }) => {
      const asked = pending[askers.indexOf(approval.botId)];

      return asked.isFetching || seenAt >= asked.dataUpdatedAt || asked.data?.some(({ id }) => id === approval.id) === true;
    }),
    isMuted,
    isBotSpeaking: state.phase === 'live' && now - heardAt < CALL_CLIENT.level.holdMs,
    elapsedSeconds: state.liveAt === null ? 0 : Math.max(0, Math.floor((endedOrNow - state.liveAt) / 1000)),
    toggleMute,
    end,
    retry: () => restart(false),
    replace: () => restart(true),
  };
}
