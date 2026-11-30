import { COLLABORATION } from './collaboration.constants';
import type { CollaborationServiceDeps } from '../../types/collaboration.types';
import type { CollaborationBotParams } from '@repo/runtime/server';

export async function collaborationQueryBots({ store }: CollaborationServiceDeps, { botId }: CollaborationBotParams) {
  return store.bots.list()
    .filter((bot) => bot.id !== botId)
    .sort((a, b) => (a.name < b.name ? -1 : Number(a.name > b.name)))
    .map(({ id, name, handle, instructions }) => ({
      id,
      name,
      handle,
      summary: instructions.replace(/\s+/g, ' ').trim().slice(0, COLLABORATION.maxSummaryLength),
    }));
}
