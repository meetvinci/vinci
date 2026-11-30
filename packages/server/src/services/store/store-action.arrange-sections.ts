import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreArrangement, StoreServiceDeps } from '../../types/store.types';

export function storeActionArrangeSections(deps: StoreServiceDeps, { ids }: StoreArrangement): Promise<void> {
  return storeWrite(deps, async () => {
    const updatedAt = Date.now();

    await storeDriverRequest({
      ...deps,
      method: 'POST',
      path: '/sidebar-sections/arrange',
      body: { sectionIds: ids, updatedAt },
    }, storeEmpty);

    for (const [rank, id] of ids.entries()) {
      const section = deps.rows.sections.get(id);

      if (section) {
        deps.rows.sections.set(id, {
          ...section,
          rank,
          updatedAt,
        });
      }
    }
  });
}
