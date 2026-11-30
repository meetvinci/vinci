import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { sidebarSectionNotify } from './sidebar-section.utils';
import type { SidebarSectionServiceDeps } from '../../types/sidebar-section.types';
import type { SidebarSectionTarget } from '@repo/contracts/universal';

export async function sidebarSectionActionRemove(deps: SidebarSectionServiceDeps, { sectionId }: SidebarSectionTarget) {
  match(deps.store.sections.get(sectionId))
    .with(P.nonNullable, () => undefined)
    .otherwise(() => {
      throw new Errors.NOT_FOUND({ resource: 'sidebar section' });
    });

  await deps.store.sections.remove(sectionId);

  sidebarSectionNotify(deps);
}
