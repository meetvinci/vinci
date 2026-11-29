import { z } from 'zod';

export const SPEECH = {
  maxInputChars: 32_000,
  maxSpokenChars: 6000,
  sampleRate: 24_000,
  defaultVoice: 'cedar',
  voices: ['cedar', 'marin', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'],
} as const;

export const speechVoice = z.enum(SPEECH.voices);

export const speechSettings = z.object({ voice: speechVoice });

export const speechConfigure = z.object({ voice: speechVoice.optional() });

export const speechSpeak = z.object({ text: z.string().trim().min(1).max(SPEECH.maxInputChars) });

export const speechChunk = z.object({ audio: z.base64() });

export type SpeechVoice = z.infer<typeof speechVoice>;
export type SpeechSettings = z.infer<typeof speechSettings>;
export type SpeechConfigureInput = z.infer<typeof speechConfigure>;
export type SpeechSpeakInput = z.infer<typeof speechSpeak>;
export type SpeechChunk = z.infer<typeof speechChunk>;
