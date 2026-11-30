import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { sidebarSectionNotify, sidebarSectionRecord } from './sidebar-section.utils';
import type { SidebarSectionServiceDeps } from '../../types/sidebar-section.types';
import type { SidebarSectionSetCollapsedInput } from '@repo/contracts/universal';

export async function sidebarSectionActionSetCollapsed(deps: SidebarSectionServiceDeps, { sectionId, isCollapsed }: SidebarSectionSetCollapsedInput) {
  match(deps.store.sections.get(sectionId))
    .with(P.nonNullable, () => undefined)
    .otherwise(() => {
      throw new Errors.NOT_FOUND({ resource: 'sidebar section' });
    });

  const section = await deps.store.sections.update({ id: sectionId, isCollapsed });

  sidebarSectionNotify(deps);

  return sidebarSectionRecord(section);
}
