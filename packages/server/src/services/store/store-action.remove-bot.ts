import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreTarget } from '../../types/store.types';

export function storeActionRemoveBot(deps: StoreServiceDeps, { id }: StoreTarget): Promise<void> {
  return storeWrite(deps, async () => {
    await storeDriverRequest({
      ...deps,
      method: 'DELETE',
      path: `/bots/${id}`,
    }, storeEmpty);
    deps.rows.bots.delete(id);
    deps.rows.starts.delete(id);
    deps.rows.preferences.delete(id);
  });
}
