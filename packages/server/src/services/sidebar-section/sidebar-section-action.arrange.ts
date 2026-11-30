import { Errors } from '@repo/errors/universal';
import { match } from 'ts-pattern';
import { sidebarSectionNotify } from './sidebar-section.utils';
import type { SidebarSectionServiceDeps } from '../../types/sidebar-section.types';
import type { SidebarSectionArrangeInput } from '@repo/contracts/universal';

export async function sidebarSectionActionArrange(deps: SidebarSectionServiceDeps, { sectionIds }: SidebarSectionArrangeInput) {
  match(new Set(sectionIds).size === sectionIds.length && sectionIds.every((sectionId) => deps.store.sections.get(sectionId) !== undefined))
    .with(true, () => undefined)
    .with(false, () => {
      throw new Errors.NOT_FOUND({ resource: 'sidebar section' });
    })
    .exhaustive();

  await deps.store.sections.arrange(sectionIds);

  sidebarSectionNotify(deps);
}
