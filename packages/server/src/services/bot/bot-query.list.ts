import { botRecord } from './bot.utils';
import type { BotStoreDeps } from '../../types/bot.types';

export async function botQueryList({ store }: BotStoreDeps) {
  return store.bots.list().map(botRecord);
}
