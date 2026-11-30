import { log } from '@repo/logger/server';
import { match } from 'ts-pattern';
import { globalClients } from './global.utils';
import type * as GlobalTypes from '../../types/global.types';

export async function globalActionCopy(deps: GlobalTypes.GlobalServiceDeps, { user, section }: GlobalTypes.GlobalCopyParams): Promise<void> {
  const { template, person } = await globalClients(deps, { user });

  await match(section)
    .with('models', async () => {
      await person.providers.import(await template.providers.export());
    })
    .with('chat', 'tools', 'secrets', () => undefined)
    .with('sources', async () => {
      const [skills, instructions, plugins, mcp, { files, skipped }] = await Promise.all([
        template.skills.settings(),
        template.instructions.settings(),
        template.plugins.settings(),
        template.mcp.settings(),
        template.workspace.export(),
      ]);

      match(skipped)
        .with([], () => undefined)
        .otherwise(() => log.warn({
          tag: 'hub',
          message: 'Shared folder copied without its links and special files',
          user: user.id,
          skipped,
        }));

      await person.workspace.import({ files });
      await person.skills.configure(skills);
      await person.instructions.configure(instructions);
      await person.plugins.configure(plugins);
      await person.mcp.configure(mcp);
    })
    .exhaustive();
}
