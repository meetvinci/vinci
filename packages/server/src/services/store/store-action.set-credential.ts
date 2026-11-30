import { match, P } from 'ts-pattern';
import { storeEmpty } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeWrite } from './store.utils';
import type { StoreCredentialSetParams, StoreServiceDeps } from '../../types/store.types';

export function storeActionSetCredential(deps: StoreServiceDeps, { key, value }: StoreCredentialSetParams): Promise<void> {
  return storeWrite(deps, async () => {
    const now = Date.now();

    await storeDriverRequest({
      ...deps,
      method: 'PUT',
      path: '/credentials',
      body: { key, value, updatedAt: now, modes: deps.rows.global.modes },
    }, storeEmpty);

    match(value)
      .with(null, () => {
        deps.rows.credentials.delete(key);
        deps.rows.values.delete(key);
      })
      .with(P.string, (saved) => {
        deps.rows.credentials.set(key, {
          key,
          createdAt: deps.rows.credentials.get(key)?.createdAt ?? now,
          updatedAt: now,
        });
        deps.rows.values.set(key, saved);
      })
      .exhaustive();
  });
}
