import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWebPushEndpoint, storeWrite } from './store.utils';
import type { StoreServiceDeps, StoreWebPushParams } from '../../types/store.types';

export function storeActionSetWebPush(deps: StoreServiceDeps, { id, webPush, ifEndpoint }: StoreWebPushParams): Promise<void> {
  return storeWrite(deps, async () => {
    await storeDriverRequest({
      ...deps,
      method: 'PUT',
      path: `/devices/${id}/web-push`,
      body: { webPush, ifEndpoint },
    }, storeEmpty);

    const endpoint = storeWebPushEndpoint(webPush);

    for (const device of deps.rows.devices.values()) {
      const current = storeWebPushEndpoint(device.webPush);

      if (device.id === id && (ifEndpoint === undefined || current === ifEndpoint)) {
        deps.rows.devices.set(id, { ...device, webPush });
      } else if (device.id !== id && endpoint !== null && current === endpoint) {
        deps.rows.devices.set(device.id, { ...device, webPush: null });
      }
    }
  });
}
