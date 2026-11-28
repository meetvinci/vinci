import { speechActionSpeak } from './speech-action.speak';
import { speechText } from './speech.utils';
import type { SpeechServiceDeps, SpeechSpeakParams } from '../../types/speech.types';

export function makeSpeechService(deps: SpeechServiceDeps) {
  return {
    actions: {
      speak: (params: SpeechSpeakParams) => speechActionSpeak(deps, params),
    },
    queries: {
      spoken: (markdown: string) => speechText(markdown),
    },
  };
}

export type SpeechService = ReturnType<typeof makeSpeechService>;
