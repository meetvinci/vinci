import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StorePairingGrant, StoreServiceDeps } from '../../types/store.types';

export function storeActionGrant(deps: StoreServiceDeps, grant: StorePairingGrant): Promise<boolean> {
  return storeWrite(deps, () => storeDriverRequest({
    ...deps,
    method: 'POST',
    path: '/pairing-grants',
    body: grant,
  }, storeEmpty)
    .then(() => true)
    .catch((error: unknown) => match(error)
      .with(P.instanceOf(Errors.CONFLICT), () => false)
      .otherwise(() => {
        throw error;
      })));
}
