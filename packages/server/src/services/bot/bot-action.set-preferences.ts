import { botPreferenceNotify, botPreferenceRecord, botPreferenceScheduleExpiry } from './bot-preference.utils';
import { botQueryGet } from './bot-query.get';
import type { BotPreferencesUpdate, BotServiceDeps } from '../../types/bot.types';

export async function botActionSetPreferences(deps: BotServiceDeps, { botId, ...patch }: BotPreferencesUpdate) {
  await botQueryGet(deps, { botId });

  const row = await deps.store.preferences.set({ botId, ...patch });

  botPreferenceNotify(deps);
  botPreferenceScheduleExpiry(deps);

  return botPreferenceRecord(row);
}
