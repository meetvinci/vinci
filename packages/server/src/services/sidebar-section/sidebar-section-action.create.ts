import { sidebarSectionNotify, sidebarSectionRecord } from './sidebar-section.utils';
import type { SidebarSectionServiceDeps } from '../../types/sidebar-section.types';
import type { SidebarSectionCreateInput } from '@repo/contracts/universal';

export async function sidebarSectionActionCreate(deps: SidebarSectionServiceDeps, { name }: SidebarSectionCreateInput) {
  const last = deps.store.sections.list().at(-1);

  const row = await deps.store.sections.create({
    id: crypto.randomUUID(),
    name,
    rank: (last?.rank ?? -1) + 1,
  });

  sidebarSectionNotify(deps);

  return sidebarSectionRecord(row);
}
