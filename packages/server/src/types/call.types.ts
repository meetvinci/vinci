import { CALL, callVoice } from '@repo/contracts/universal';
import { z } from 'zod';
import type { BotService } from '../services/bot/bot.service';
import type { ConversationService } from '../services/conversation/conversation.service';
import type { SettingsService } from '../services/settings/settings.service';
import type { SpeechService } from '../services/speech/speech.service';
import type { TranscriptionService } from '../services/transcription/transcription.service';
import type { CallEndReason, CallEvent, CallVoice } from '@repo/contracts/universal';
import type { ProviderService, RuntimeService } from '@repo/runtime/server';

export interface CallServiceDeps {
  settings: SettingsService;
  transcription: TranscriptionService;
  speech: SpeechService;
  bots: BotService;
  runtime: RuntimeService;
  conversation: ConversationService;
  providers: ProviderService;
}

export interface CallRuntimeDeps extends CallServiceDeps {
  state: CallState;
}

export interface CallState {
  current: CallLive | null;
  isStarting: boolean;
  isClosing: boolean;
  summaries: Set<Promise<void>>;
  summaryAborts: AbortController;
}

export interface CallLine {
  speaker: 'person' | 'bot';
  text: string;
}

export interface CallLive {
  id: string;
  botId: string;
  botName: string;
  startedAt: number;
  endsAt: number;
  endsBy: Extract<CallEndReason, 'limit' | 'daily_limit'>;
  sideband: CallSideband;
  lines: CallLine[];
  heard: CallHeard[];
  heardUntilMs: number;
  clockAt: number;
  spokenUntilMs: number;
  farewell: CallFarewell;
  locale: string | undefined;
  approvals: Map<string, CallApproval>;
  requests: CallRequest[];
  listeners: Set<(event: CallEvent) => void>;
  unwatched: ReturnType<typeof setTimeout> | undefined;
  onUnwatched: () => void;
  aborts: AbortController;
  ending: Promise<number> | null;
}

export interface CallFarewell {
  timer: ReturnType<typeof setTimeout> | undefined;
  checked: string;
  delegated: CallLine | null;
}

export interface CallApproval {
  botId: string;
  botName: string;
  sentence: string;
  isSpoken: boolean;
  isApproved: boolean | null;
}

export interface CallRequest {
  text: string;
  reply: string | null;
  isDone: boolean;
  tools: CallToolUse[];
  approvals: string[];
}

export interface CallToolUse {
  key: string;
  botId: string;
  name: string;
  consultedId: string | null;
  output: string | null;
}

export interface CallApprovalOutcomeParams {
  isApproved: boolean | null;
  isWaiting: boolean;
}

export interface CallConsulted {
  askerKey: string;
  stop: () => void;
}

export type CallWatchListener<T> = (state: T) => void;

export interface CallApprovalPromptParams {
  sentence: string;
  consultedName: string | null;
}

export interface CallHeard {
  startMs: number;
  text: string;
}

export interface CallUsage {
  day: string;
  seconds: number;
}

export interface CallEndParams {
  callId: string;
  reason: CallEndReason;
}

export interface CallWatchListening {
  stop?: () => void;
  isClosed: boolean;
}

export interface CallWatchParams {
  callId: string;
  signal?: AbortSignal;
}

export interface CallSummaryPromptParams {
  transcript: string;
  minutes: number;
  language: string | null;
  requests: string[];
  approvals: string[];
}

export interface CallSummaryRequestParams {
  request: CallRequest;
  index: number;
  names: Map<string, string>;
  approvals: string[];
}

export interface CallSummaryNoteParams {
  text: string;
  minutes: number;
}

export interface CallSummarizeParams {
  call: CallLive;
  seconds: number;
  signal?: AbortSignal;
}

export interface CallDelegateParams {
  call: CallLive;
  delegationId: string;
  offsetMs: number;
}

export interface CallDriverCreateParams {
  apiKey: string;
  sdpOffer: string;
  instructions: string;
  voice: CallVoice;
}

export interface CallDriverCreated {
  sessionId: string;
  sdpAnswer: string;
}

export interface CallDriverEndParams {
  apiKey: string;
  sessionId: string;
}

export interface CallDriverAttachParams {
  apiKey: string;
  sessionId: string;
  onEvent: (event: CallProviderEvent) => void;
  onClose: () => void;
}

export interface CallSideband {
  send: (event: CallClientEvent) => void;
  close: () => Promise<void>;
}

export type CallClientEvent =
  | { type: 'session.instructions.append' | 'session.commentary.append' | 'session.thinking.append'; delegation_id: string | null; content: string }
  | { type: 'session.close' };

const callProviderEvent = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('session.input_transcript.delta'),
    delta: z.string(),
    start_ms: z.number(),
    end_ms: z.number().optional(),
  }),
  z.object({
    type: z.literal('session.output_transcript.delta'),
    delta: z.string(),
    end_ms: z.number().optional(),
  }),
  z.object({
    type: z.literal('session.delegation.created'),
    offset_ms: z.number(),
    delegation: z.object({ id: z.string() }),
  }),
  z.object({ type: z.literal('session.closed'), reason: z.string().nullish() }),
  z.object({ type: z.literal('error'), error: z.object({ code: z.string().nullish() }) }),
]);

export type CallProviderEvent = z.infer<typeof callProviderEvent>;

const callJson = z.string()
  .transform((value, context) => {
    try {
      return JSON.parse(value);
    } catch {
      context.addIssue({ code: 'custom', message: 'Not JSON' });

      return z.NEVER;
    }
  });

export const callProviderMessage = callJson.pipe(callProviderEvent);

export const callConsultDetails = z.object({
  recipientId: z.string(),
  recipientConversationId: z.number().int(),
});

export const callStoredUsage = callJson.pipe(z.object({ day: z.string(), seconds: z.number().nonnegative() }));

export const callStoredMaxMinutes = z.coerce.number().int().min(1).max(CALL.maxMinutes).catch(CALL.defaultMaxMinutes);

export const callStoredVoice = callVoice.catch(CALL.defaultVoice);

export const callStoredDailyMinutes = z.coerce.number().int().min(1).max(CALL.maxDailyMinutes).catch(CALL.defaultDailyMinutes);

export const callProviderSession = z.object({
  session: z.object({ id: z.string().min(1) }),
  transport: z.object({ sdp: z.string().min(1) }),
});
