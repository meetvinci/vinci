import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { sidebarSectionNotify, sidebarSectionRecord } from './sidebar-section.utils';
import type { SidebarSectionServiceDeps } from '../../types/sidebar-section.types';
import type { SidebarSectionRenameInput } from '@repo/contracts/universal';

export async function sidebarSectionActionRename(deps: SidebarSectionServiceDeps, { sectionId, name }: SidebarSectionRenameInput) {
  match(deps.store.sections.get(sectionId))
    .with(P.nonNullable, () => undefined)
    .otherwise(() => {
      throw new Errors.NOT_FOUND({ resource: 'sidebar section' });
    });

  const section = await deps.store.sections.update({ id: sectionId, name });

  sidebarSectionNotify(deps);

  return sidebarSectionRecord(section);
}
