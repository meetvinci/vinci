import { match } from 'ts-pattern';
import { botActionStart } from './bot-action.start';
import { botQueue } from './bot.utils';
import type { BotServiceDeps } from '../../types/bot.types';
import type { BotGetInput } from '@repo/contracts/universal';

export function botActionOpen(deps: BotServiceDeps, { botId }: BotGetInput) {
  return botQueue(deps, botId, async () => {
    await match(deps.store.bots.isStartPending(botId))
      .with(true, async () => {
        const history = await deps.runtime.queries.history({ botId, limit: 1 });

        await match(history.items.length === 0)
          .with(true, () => botActionStart(deps, { botId }))
          .with(false, () => undefined)
          .exhaustive();

        await deps.store.bots.clearStart(botId);
      })
      .with(false, () => undefined)
      .exhaustive();
  });
}
