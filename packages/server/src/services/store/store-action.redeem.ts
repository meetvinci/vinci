import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { storeDevice } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreDevice, StorePairingRedeem, StoreServiceDeps } from '../../types/store.types';

export function storeActionRedeem(deps: StoreServiceDeps, redeem: StorePairingRedeem): Promise<StoreDevice | null> {
  return storeWrite(deps, () => storeDriverRequest({
    ...deps,
    method: 'POST',
    path: '/pairing-grants/redeem',
    body: redeem,
  }, storeDevice)
    .then((device) => {
      deps.rows.devices.set(device.id, device);

      return device;
    })
    .catch((error: unknown) => match(error)
      .with(P.instanceOf(Errors.NOT_FOUND), () => null)
      .otherwise(() => {
        throw error;
      })));
}
