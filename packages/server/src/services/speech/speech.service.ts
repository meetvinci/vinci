import { speechActionConfigure } from './speech-action.configure';
import { speechActionSpeak } from './speech-action.speak';
import { speechQuerySettings } from './speech-query.settings';
import { speechText } from './speech.utils';
import type { SpeechServiceDeps, SpeechSpeakParams } from '../../types/speech.types';
import type { SpeechConfigureInput } from '@repo/contracts/universal';

export function makeSpeechService(deps: SpeechServiceDeps) {
  return {
    actions: {
      configure: (input: SpeechConfigureInput) => speechActionConfigure(deps, input),
      speak: (params: SpeechSpeakParams) => speechActionSpeak(deps, params),
    },
    queries: {
      settings: () => speechQuerySettings(deps),
      spoken: (markdown: string) => speechText(markdown),
    },
  };
}

export type SpeechService = ReturnType<typeof makeSpeechService>;
