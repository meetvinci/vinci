import { log } from '@repo/logger/server';
import { globalActionRefresh } from './global-action.refresh';
import { globalActionSync } from './global-action.sync';
import { GLOBAL } from './global.constants';
import { globalWrittenSection } from './global.utils';
import type * as GlobalTypes from '../../types/global.types';

export function globalActionChanged(deps: GlobalTypes.GlobalServiceDeps, { procedure, by }: GlobalTypes.GlobalChangedParams): void {
  const section = globalWrittenSection(procedure);

  if (!section) {
    return;
  }

  if (GLOBAL.readSections.has(section)) {
    void globalActionRefresh(deps, {}).catch((error: unknown) => log.warn({
      tag: 'hub',
      message: 'People\'s daemons did not read the global settings again; they do on their own within a minute',
      section,
      error,
    }));

    return;
  }

  deps.state.dirty.add(section);

  if (deps.state.running.has(section)) {
    return;
  }

  const globalChangedRun = async (): Promise<void> => {
    if (!deps.state.dirty.delete(section)) {
      return;
    }

    await globalActionSync(deps, { section, by }).catch((error: unknown) => log.error({
      tag: 'hub',
      message: 'Copying a global section failed',
      section,
      error,
    }));
    await globalChangedRun();
  };

  deps.state.running.set(section, globalChangedRun().finally(() => deps.state.running.delete(section)));
}
