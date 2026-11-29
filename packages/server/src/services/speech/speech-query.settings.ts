import { speechStoredVoice } from '../../types/speech.types';
import { SPEECH_SERVICE } from './speech.constants';
import type { SpeechServiceDeps } from '../../types/speech.types';
import type { SpeechSettings } from '@repo/contracts/universal';

export async function speechQuerySettings({ settings }: SpeechServiceDeps): Promise<SpeechSettings> {
  const stored = await settings.queries.get({ keys: [SPEECH_SERVICE.voiceSetting] });

  return { voice: speechStoredVoice.parse(stored.at(0)?.value) };
}
