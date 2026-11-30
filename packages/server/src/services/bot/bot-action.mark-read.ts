import { botPreferenceRecord } from './bot-preference.utils';
import { botQueryGet } from './bot-query.get';
import type { BotMarkReadParams, BotServiceDeps } from '../../types/bot.types';

export async function botActionMarkRead(deps: BotServiceDeps, { botId, throughEntryId }: BotMarkReadParams) {
  await botQueryGet(deps, { botId });

  const row = await deps.store.preferences.set({
    botId,
    readThroughEntryId: Math.max(deps.store.preferences.get(botId)?.readThroughEntryId ?? 0, throughEntryId),
  });

  for (const listener of deps.changes) {
    listener();
  }

  return botPreferenceRecord(row);
}
