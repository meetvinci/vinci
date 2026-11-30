import { log } from '@repo/logger/server';
import { globalFile } from '../../types/global.types';
import type * as GlobalTypes from '../../types/global.types';

export async function globalActionReload(deps: GlobalTypes.GlobalServiceDeps): Promise<void> {
  const { state } = deps;

  if (state.pending > 0 || (state.isLoaded && !state.isBroken)) {
    return;
  }

  const read = await deps.accounts.queries.sections().then((sections) => ({ file: globalFile.parse(sections), isBroken: false })).catch((error: unknown) => {
    log.error({
      tag: 'hub',
      message: 'The global settings modes cannot be read from the API: section writes and global changes are refused until it answers',
      error,
    });

    return { file: { users: {} }, isBroken: true };
  });

  if (state.pending > 0) {
    return;
  }

  state.file = read.file;
  state.isBroken = read.isBroken;
  state.isLoaded = true;
}
