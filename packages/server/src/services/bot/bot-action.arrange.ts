import { Errors } from '@repo/errors/universal';
import { match } from 'ts-pattern';
import type { BotArrangeParams, BotServiceDeps } from '../../types/bot.types';

export async function botActionArrange(deps: BotServiceDeps, { botIds, isPinned, sectionId }: BotArrangeParams) {
  const isSectionFound = sectionId === undefined || sectionId === null || deps.store.sections.get(sectionId) !== undefined;

  match(botIds.every((botId) => deps.store.bots.get(botId) !== undefined) && isSectionFound)
    .with(true, () => undefined)
    .with(false, () => {
      throw new Errors.NOT_FOUND({ resource: isSectionFound ? 'bot' : 'sidebar section' });
    })
    .exhaustive();

  await deps.store.preferences.arrange({
    botIds,
    isPinned,
    sectionId,
  });

  for (const listener of deps.changes) {
    listener();
  }
}
