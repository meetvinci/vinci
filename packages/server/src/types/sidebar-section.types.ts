import type { StoreService } from './store.types';

export type SidebarSectionChangeListener = () => void;

export interface SidebarSectionServiceDeps {
  store: StoreService;
  changes: Set<SidebarSectionChangeListener>;
}
