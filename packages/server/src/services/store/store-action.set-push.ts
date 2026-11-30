import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreDevicePushParams, StoreServiceDeps } from '../../types/store.types';

export function storeActionSetPush(deps: StoreServiceDeps, { id, pushToken, pushUrl }: StoreDevicePushParams): Promise<void> {
  return storeWrite(deps, async () => {
    await storeDriverRequest({
      ...deps,
      method: 'PUT',
      path: `/devices/${id}/push`,
      body: { pushToken, pushUrl },
    }, storeEmpty);

    for (const device of deps.rows.devices.values()) {
      if (device.id === id) {
        deps.rows.devices.set(id, {
          ...device,
          pushToken,
          pushUrl,
        });
      } else if (pushToken !== null && device.pushToken === pushToken) {
        deps.rows.devices.set(device.id, {
          ...device,
          pushToken: null,
          pushUrl: null,
        });
      }
    }
  });
}
