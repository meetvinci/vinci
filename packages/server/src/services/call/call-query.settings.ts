import { callStoredSettings } from './call.utils';
import type { CallServiceDeps } from '../../types/call.types';
import type { CallSettings } from '@repo/contracts/universal';

export async function callQuerySettings({ settings, transcription }: CallServiceDeps): Promise<CallSettings> {
  const [stored, { isConfigured }] = await Promise.all([
    callStoredSettings(settings),
    transcription.queries.settings(),
  ]);

  return { ...stored, isAvailable: stored.isAllowed && isConfigured };
}
