import type { CallEndReason, CallEvent, ToolApproval } from '@repo/contracts/universal';

export type CallSpeaker = Extract<CallEvent, { type: 'caption' }>['speaker'];

export type CallPhase = 'starting' | 'connecting' | 'live' | 'ended';

export type CallProblem = 'busy' | 'limit' | 'unavailable' | 'failed' | 'denied' | 'no_microphone' | 'microphone_failed';

export interface CallCaption {
  id: number;
  speaker: CallSpeaker;
  text: string;
}

export interface CallApproval {
  approval: ToolApproval;
  botName: string;
  seenAt: number;
}

export interface CallState {
  phase: CallPhase;
  reason: CallEndReason | null;
  problem: CallProblem | null;
  liveAt: number | null;
  endedAt: number | null;
  captions: CallCaption[];
  activity: string | null;
  approvals: CallApproval[];
  secondsLeft: number | null;
}

export interface CallSession {
  controller: AbortController;
  stream: MediaStream | null;
  peer: RTCPeerConnection | null;
  audio: HTMLAudioElement;
  meter: AudioContext;
  callId: string | null;
  lostTimer: ReturnType<typeof setTimeout> | null;
}
