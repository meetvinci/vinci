import { storeSidebarSection } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreSidebarSection, StoreSidebarSectionUpdateParams } from '../../types/store.types';

export function storeActionUpdateSection(deps: StoreServiceDeps, { id, ...changes }: StoreSidebarSectionUpdateParams): Promise<StoreSidebarSection> {
  return storeWrite(deps, async () => {
    const saved = await storeDriverRequest({
      ...deps,
      method: 'PATCH',
      path: `/sidebar-sections/${id}`,
      body: { ...changes, updatedAt: Date.now() },
    }, storeSidebarSection);

    deps.rows.sections.set(saved.id, saved);

    return saved;
  });
}
