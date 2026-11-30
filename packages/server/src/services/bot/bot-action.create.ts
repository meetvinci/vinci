import { match } from 'ts-pattern';
import { botActionConfigure } from './bot-action.configure';
import { botValues } from './bot.utils';
import type { BotServiceDeps } from '../../types/bot.types';
import type { BotCreateInput } from '@repo/contracts/universal';

export async function botActionCreate(deps: BotServiceDeps, params: BotCreateInput) {
  deps.runtime.queries.validateModel(params);

  const now = Date.now();
  const botId = crypto.randomUUID();

  // SAFETY: the folder is made before the row is saved, so a full disk never leaves a bot without one. A failed save takes the new folder with it once the store, read again, does not hold the row; while the store cannot be read the row may exist, and the folder stays.
  await deps.workspace.actions.prepareDirectory({ botId });

  await deps.store.bots.create({
    ...botValues(params),
    id: botId,
    createdAt: now,
    updatedAt: now,
  })
    .catch(async (error: unknown) => {
      await match(deps.store.isStale() || deps.store.bots.get(botId) !== undefined)
        .with(true, () => undefined)
        .with(false, () => deps.workspace.actions.removeDirectory({ botId }).catch(() => undefined))
        .exhaustive();

      throw error;
    });

  for (const listener of deps.changes) {
    listener();
  }

  return botActionConfigure(deps, { botId });
}
