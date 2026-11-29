import { SPEECH, speechVoice } from '@repo/contracts/universal';
import { z } from 'zod';
import type { SettingsService } from '../services/settings/settings.service';
import type { TranscriptionService } from '../services/transcription/transcription.service';
import type { SpeechSpeakInput, SpeechVoice } from '@repo/contracts/universal';

export interface SpeechServiceDeps {
  settings: SettingsService;
  transcription: TranscriptionService;
}

export interface SpeechSpeakParams extends SpeechSpeakInput {
  signal?: AbortSignal;
}

export interface SpeechDriverParams {
  apiKey: string;
  text: string;
  voice: SpeechVoice;
  signal?: AbortSignal;
}

export interface SpeechRun {
  kind: 'list' | 'table' | 'text';
  items: string[][];
}

export const speechStoredVoice = speechVoice.catch(SPEECH.defaultVoice);

const speechProviderEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('response.output_audio.delta'), delta: z.base64() }),
  z.object({ type: z.literal('response.done'), response: z.object({ status: z.string() }) }),
  z.object({ type: z.literal('error'), error: z.object({ code: z.string().nullish() }) }),
]);

export const speechProviderMessage = z.string()
  .transform((value, context) => {
    try {
      return JSON.parse(value);
    } catch {
      context.addIssue({ code: 'custom', message: 'Not JSON' });

      return z.NEVER;
    }
  })
  .pipe(speechProviderEvent);
