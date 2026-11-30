import { botActionConfigure } from './bot-action.configure';
import { botValues } from './bot.utils';
import type { BotServiceDeps } from '../../types/bot.types';
import type { BotCreateInput } from '@repo/contracts/universal';

export async function botActionCreate(deps: BotServiceDeps, params: BotCreateInput) {
  deps.runtime.queries.validateModel(params);

  const now = Date.now();
  const botId = crypto.randomUUID();

  // SAFETY: the folder is made before the row is saved, so a full disk never leaves a bot without one; a row the
  await deps.workspace.actions.prepareDirectory({ botId });

  await deps.store.bots.create({
    ...botValues(params),
    id: botId,
    createdAt: now,
    updatedAt: now,
  })
    .catch(async (error: unknown) => {
      await deps.workspace.actions.removeDirectory({ botId }).catch(() => undefined);
      throw error;
    });

  for (const listener of deps.changes) {
    listener();
  }

  return botActionConfigure(deps, { botId });
}
