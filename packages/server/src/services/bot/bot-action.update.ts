import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { botActionConfigure } from './bot-action.configure';
import { botQueue, botRecord, botValues } from './bot.utils';
import type { BotServiceDeps } from '../../types/bot.types';
import type { BotUpdateInput } from '@repo/contracts/universal';

export async function botActionUpdate(deps: BotServiceDeps, { botId, ...changes }: BotUpdateInput) {
  // SAFETY: the bot's queue keeps two changes to one bot from both starting from the same earlier row.
  await botQueue(deps, botId, async () => {
    const { id: _id, createdAt: _createdAt, ...previous } = match(deps.store.bots.get(botId))
      .with(P.nonNullable, botRecord)
      .otherwise(() => {
        throw new Errors.NOT_FOUND({ resource: 'bot', resourceId: botId });
      });

    const { updatedAt, ...bot } = { ...previous, ...changes, updatedAt: Date.now() };
    deps.runtime.queries.validateModel(bot);

    match(deps.store.bots.list().some((other) => other.handle === bot.handle && other.id !== botId))
      .with(true, () => {
        throw new Errors.CONFLICT();
      })
      .with(false, () => undefined)
      .exhaustive();

    // SAFETY: only the fields this change names are sent, so a model swap saved meanwhile is not written back over.
    const values = botValues(bot);
    const sent = Object.fromEntries(Object.entries(values).filter(([field]) => Object.hasOwn(changes, field)));

    await deps.store.bots.update([{ id: botId, ...sent, updatedAt }]);
  });

  for (const listener of deps.changes) {
    listener();
  }

  return botActionConfigure(deps, { botId });
}
