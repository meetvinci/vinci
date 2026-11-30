import { TRANSCRIPTION_SERVICE } from './transcription.constants';
import type { TranscriptionKey, TranscriptionServiceDeps } from '../../types/transcription.types';

export async function transcriptionQueryExport({ credentials }: TranscriptionServiceDeps): Promise<TranscriptionKey> {
  return { apiKey: await credentials.queries.get({ key: TRANSCRIPTION_SERVICE.credential }) };
}
