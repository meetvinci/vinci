import { sidebarSectionRecord } from './sidebar-section.utils';
import type { SidebarSectionServiceDeps } from '../../types/sidebar-section.types';

export async function sidebarSectionQueryList({ store }: SidebarSectionServiceDeps) {
  return store.sections.list().map(sidebarSectionRecord);
}
