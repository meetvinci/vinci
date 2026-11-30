import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { botActionConfigure } from './bot-action.configure';
import { botRecord } from './bot.utils';
import type { BotServiceDeps } from '../../types/bot.types';
import type { BotSwapModelsInput, BotSwapModelsResult } from '@repo/contracts/universal';

export async function botActionSwapModels(deps: BotServiceDeps, params: BotSwapModelsInput): Promise<BotSwapModelsResult> {
  deps.runtime.queries.validateModel(params.to);

  const bots = [...new Set(params.botIds)].map((botId) => match(deps.store.bots.get(botId))
    .with(P.nonNullable, botRecord)
    .otherwise(() => {
      throw new Errors.NOT_FOUND({ resource: 'bot', resourceId: botId });
    }));

  const now = Date.now();

  const changes = bots.flatMap((bot) => {
    const fallbackModel = match({ includeFallbacks: params.includeFallbacks, fallbackModel: bot.fallbackModel })
      .with(
        { includeFallbacks: true, fallbackModel: { modelProvider: params.from.modelProvider, modelId: params.from.modelId } },
        () => params.to,
      )
      .otherwise(() => bot.fallbackModel);

    const next = match(bot)
      .with({ modelProvider: params.from.modelProvider, modelId: params.from.modelId }, () => ({ ...bot, ...params.to, fallbackModel }))
      .otherwise(() => ({ ...bot, fallbackModel }));

    const hasPrimaryChanged = bot.modelProvider !== next.modelProvider || bot.modelId !== next.modelId || bot.thinkingLevel !== next.thinkingLevel;
    const hasFallbackChanged = JSON.stringify(bot.fallbackModel) !== JSON.stringify(next.fallbackModel);

    return match(hasPrimaryChanged || hasFallbackChanged)
      .with(false, () => [])
      .with(true, () => {
        deps.runtime.queries.validateModel(next);
        return [{ next, hasPrimaryChanged, hasFallbackChanged }];
      })
      .exhaustive();
  });

  // SAFETY: one store call, so every bot changes or none does.
  await match(changes)
    .with([], () => undefined)
    .otherwise(() => deps.store.bots.update(changes.map(({ next, hasPrimaryChanged, hasFallbackChanged }) => ({
      id: next.id,
      ...match(hasPrimaryChanged)
        .with(true, () => ({ modelProvider: next.modelProvider, modelId: next.modelId, thinkingLevel: next.thinkingLevel }))
        .with(false, () => ({}))
        .exhaustive(),
      ...match(hasFallbackChanged)
        .with(true, () => ({ fallbackModel: JSON.stringify(next.fallbackModel) }))
        .with(false, () => ({}))
        .exhaustive(),
      updatedAt: now,
    }))));

  await match(changes)
    .with([], () => undefined)
    .otherwise(async () => {
      for (const listener of deps.changes) {
        listener();
      }

      await Promise.all(changes.map(({ next }) => botActionConfigure(deps, { botId: next.id })));
    });

  return {
    primary: changes.filter(({ hasPrimaryChanged }) => hasPrimaryChanged).length,
    fallbacks: changes.filter(({ hasFallbackChanged }) => hasFallbackChanged).length,
  };
}
