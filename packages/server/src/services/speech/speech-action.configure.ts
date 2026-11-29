import { speechQuerySettings } from './speech-query.settings';
import { SPEECH_SERVICE } from './speech.constants';
import type { SpeechServiceDeps } from '../../types/speech.types';
import type { SpeechConfigureInput } from '@repo/contracts/universal';

export async function speechActionConfigure(deps: SpeechServiceDeps, { voice }: SpeechConfigureInput) {
  await deps.settings.actions.set({ records: voice === undefined ? [] : [{ key: SPEECH_SERVICE.voiceSetting, value: voice }] });

  return speechQuerySettings(deps);
}
