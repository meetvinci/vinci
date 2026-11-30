import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreTarget } from '../../types/store.types';

export function storeActionRemoveSection(deps: StoreServiceDeps, { id }: StoreTarget): Promise<void> {
  return storeWrite(deps, async () => {
    await storeDriverRequest({
      ...deps,
      method: 'DELETE',
      path: `/sidebar-sections/${id}`,
    }, storeEmpty);
    deps.rows.sections.delete(id);

    for (const preference of deps.rows.preferences.values()) {
      if (preference.sectionId === id) {
        deps.rows.preferences.set(preference.botId, { ...preference, sectionId: null });
      }
    }
  });
}
