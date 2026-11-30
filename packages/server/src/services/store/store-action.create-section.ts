import { storeSidebarSection } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreSidebarSection, StoreSidebarSectionCreateParams } from '../../types/store.types';

export function storeActionCreateSection(deps: StoreServiceDeps, section: StoreSidebarSectionCreateParams): Promise<StoreSidebarSection> {
  return storeWrite(deps, async () => {
    const saved = await storeDriverRequest({
      ...deps,
      method: 'POST',
      path: '/sidebar-sections',
      body: { ...section, updatedAt: Date.now() },
    }, storeSidebarSection);

    deps.rows.sections.set(saved.id, saved);

    return saved;
  });
}
