import { storeCredentialValue } from '../../types/store.types';
import { storeDriverRequest } from './store.driver';
import { storeQueue } from './store.utils';
import type { StoreCredentialTarget, StoreServiceDeps } from '../../types/store.types';

// SAFETY: the read waits in the write queue, so it never returns a value older than a write sent before it. A read that fails wrote nothing: memory stays as it is.
// SAFETY: a key the global rows name is read from the template while its section follows global settings (the API refuses it otherwise), never from this daemon's own rows.
export function storeActionReadCredential(deps: StoreServiceDeps, { key }: StoreCredentialTarget): Promise<string | null> {
  return storeQueue(deps, async () => {
    const { global } = deps.rows;
    const isGlobal = global.credentials.has(key);
    const values = isGlobal ? global.values : deps.rows.values;
    const cached = values.get(key);

    if (cached !== undefined || !(isGlobal ? global.credentials.get(key) : deps.rows.credentials.has(key))) {
      return cached ?? null;
    }

    const { value } = await storeDriverRequest({
      ...deps,
      method: 'POST',
      path: isGlobal ? '/global/credentials/read' : '/credentials/read',
      body: { key },
    }, storeCredentialValue);

    values.set(key, value);

    return value;
  });
}
