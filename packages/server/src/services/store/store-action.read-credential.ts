import { storeCredentialValue } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeQueue } from './store.utils';
import type { StoreCredentialTarget, StoreServiceDeps } from '../../types/store.types';

// SAFETY: the read waits in the write queue, so it never returns a value older than a write sent before it. A read that fails wrote nothing: memory stays as it is.
export function storeActionReadCredential(deps: StoreServiceDeps, { key }: StoreCredentialTarget): Promise<string | null> {
  return storeQueue(deps, async () => {
    const cached = deps.rows.values.get(key);

    if (cached !== undefined || !deps.rows.credentials.has(key)) {
      return cached ?? null;
    }

    const { value } = await storeDriverRequest({
      ...deps,
      method: 'POST',
      path: '/credentials/read',
      body: { key },
    }, storeCredentialValue);

    deps.rows.values.set(key, value);

    return value;
  });
}
