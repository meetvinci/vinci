import { log } from '@repo/logger/server';
import { globalDriverClient } from './global.driver';
import type * as GlobalTypes from '../../types/global.types';

export async function globalActionRefresh(deps: GlobalTypes.GlobalServiceDeps, { ids }: GlobalTypes.GlobalRefreshParams): Promise<void> {
  const listed = ids ?? (await deps.users.queries.list()).map(({ id }) => id);

  await Promise.all(listed.map(async (id) => {
    const user = await deps.users.queries.get({ id });

    if (!user) {
      return;
    }

    await globalDriverClient((request) => deps.daemons.actions.door({ user, request })).settings.reload().catch((error: unknown) => {
      deps.daemons.actions.forget({ user });
      log.warn({
        tag: 'hub',
        message: 'A person\'s daemon did not read the global settings again; it does on its own within a minute',
        user: id,
        error,
      });
    });
  }));
}
