import { SPEECH } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { speechQuerySettings } from './speech-query.settings';
import { speechDriverSpeak } from './speech.driver';
import { speechText } from './speech.utils';
import type { SpeechServiceDeps, SpeechSpeakParams } from '../../types/speech.types';
import type { SpeechChunk } from '@repo/contracts/universal';

export async function* speechActionSpeak(deps: SpeechServiceDeps, { text, signal }: SpeechSpeakParams): AsyncGenerator<SpeechChunk> {
  const [{ apiKey }, { voice }] = await Promise.all([
    deps.transcription.queries.export(),
    speechQuerySettings(deps),
  ]);

  const spoken = speechText(text);

  if (apiKey === null) {
    throw new Errors.SPEECH_FAILED({ reason: 'unavailable' });
  }

  if (spoken.length > SPEECH.maxSpokenChars) {
    throw new Errors.SPEECH_FAILED({ reason: 'tooLong' });
  }

  yield* speechDriverSpeak({
    apiKey,
    text: spoken,
    voice,
    signal,
  });
}
