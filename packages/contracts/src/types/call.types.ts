import { z } from 'zod';
import { botGet } from './bot.types';
import { toolApproval } from './tool.types';

export const CALL = {
  maxSdpBytes: 64 * 1024,
  defaultMaxMinutes: 30,
  defaultDailyMinutes: 120,
  maxMinutes: 120,
  maxDailyMinutes: 1440,
  warningSeconds: 60,
  maxNoticeChars: 300,
} as const;

export const callSettings = z.object({
  isAllowed: z.boolean(),
  isAvailable: z.boolean(),
  maxMinutes: z.number().int().min(1).max(CALL.maxMinutes),
  dailyMinutes: z.number().int().min(1).max(CALL.maxDailyMinutes),
});

export const callConfigure = z.object({
  isAllowed: z.boolean().optional(),
  maxMinutes: z.number().int().min(1).max(CALL.maxMinutes).optional(),
  dailyMinutes: z.number().int().min(1).max(CALL.maxDailyMinutes).optional(),
});

export const callStart = botGet.extend({
  sdpOffer: z.string().min(1).max(CALL.maxSdpBytes),
  locale: z.string().trim().min(2).max(35).optional(),
  replace: z.boolean().default(false),
});

export const callStarted = z.object({
  callId: z.string(),
  sdpAnswer: z.string(),
  endsAt: z.number().int(),
});

export const callTarget = z.object({ callId: z.string().min(1).max(128) });

export const callNotice = callTarget.extend({
  approvalId: z.number().int().positive(),
  sentence: z.string().trim().min(1).max(CALL.maxNoticeChars),
});

export const callNoticeResult = z.object({ isSpoken: z.boolean() });

export const callEndResult = z.object({ isEnded: z.boolean(), durationSeconds: z.number().int().nonnegative().nullable() });

export const callEndReason = z.enum(['hangup', 'limit', 'daily_limit', 'lost', 'replaced', 'disabled', 'failed']);

export const callEvent = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('state'),
    state: z.enum(['connecting', 'live', 'ended']),
    reason: callEndReason.optional(),
    durationSeconds: z.number().int().nonnegative().optional(),
  }),
  z.object({
    type: z.literal('caption'),
    speaker: z.enum(['person', 'bot']),
    text: z.string(),
  }),
  z.object({ type: z.literal('activity'), tool: z.object({ toolName: z.string(), toolCallId: z.string() }).nullable() }),
  z.object({ type: z.literal('approval'), approval: toolApproval }),
  z.object({ type: z.literal('warning'), secondsLeft: z.number().int().nonnegative() }),
]);

export type CallSettings = z.infer<typeof callSettings>;
export type CallConfigureInput = z.infer<typeof callConfigure>;
export type CallStartInput = z.infer<typeof callStart>;
export type CallStarted = z.infer<typeof callStarted>;
export type CallTarget = z.infer<typeof callTarget>;
export type CallNoticeInput = z.infer<typeof callNotice>;
export type CallNoticeResult = z.infer<typeof callNoticeResult>;
export type CallEndResult = z.infer<typeof callEndResult>;
export type CallEndReason = z.infer<typeof callEndReason>;
export type CallEvent = z.infer<typeof callEvent>;
