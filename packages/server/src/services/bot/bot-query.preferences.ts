import { botPreferenceRecord } from './bot-preference.utils';
import type { BotPreferences, BotStoreDeps } from '../../types/bot.types';

export async function botQueryPreferences({ store }: BotStoreDeps): Promise<Map<string, BotPreferences>> {
  return new Map(store.bots.list().map(({ id }) => [id, botPreferenceRecord(store.preferences.get(id))]));
}
