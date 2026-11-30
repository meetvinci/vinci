import type { SidebarSectionServiceDeps } from '../../types/sidebar-section.types';
import type { StoreSidebarSection } from '../../types/store.types';
import type { SidebarSection } from '@repo/contracts/universal';

export function sidebarSectionRecord(row: StoreSidebarSection): SidebarSection {
  return {
    id: row.id,
    name: row.name,
    rank: row.rank,
    isCollapsed: row.isCollapsed,
  };
}

export function sidebarSectionNotify(deps: SidebarSectionServiceDeps) {
  for (const listener of deps.changes) {
    listener();
  }
}
