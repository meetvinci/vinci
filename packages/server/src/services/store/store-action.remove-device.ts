import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreTarget } from '../../types/store.types';

export function storeActionRemoveDevice(deps: StoreServiceDeps, { id }: StoreTarget): Promise<void> {
  return storeWrite(deps, async () => {
    await storeDriverRequest({
      ...deps,
      method: 'DELETE',
      path: `/devices/${id}`,
    }, storeEmpty);
    deps.rows.devices.delete(id);
  });
}
