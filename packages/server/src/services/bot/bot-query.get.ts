import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { botRecord } from './bot.utils';
import type { BotServiceDeps } from '../../types/bot.types';
import type { BotGetInput } from '@repo/contracts/universal';

export async function botQueryGet({ store }: BotServiceDeps, { botId }: BotGetInput) {
  return match(store.bots.get(botId))
    .with(P.nonNullable, botRecord)
    .otherwise(() => {
      throw new Errors.NOT_FOUND({ resource: 'bot', resourceId: botId });
    });
}
