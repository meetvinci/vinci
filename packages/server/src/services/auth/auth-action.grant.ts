import { match } from 'ts-pattern';
import { AUTH } from './auth.constants';
import { authPinCreate, authTokenHash } from './auth.utils';
import type { AuthGrant, AuthGrantParams, AuthServiceDeps } from '../../types/auth.types';

export async function authActionGrant(deps: AuthServiceDeps, params: AuthGrantParams): Promise<AuthGrant> {
  const pin = authPinCreate();
  const pinHash = await authTokenHash(pin);
  const now = Date.now();
  const expiresAt = now + AUTH.pairingLifetime;

  const isSaved = await deps.store.pairing.grant({
    pinHash,
    issuedBy: params.issuedBy,
    expiresAt,
    now,
  });

  return match(isSaved)
    .with(true, () => ({ pin, expiresAt }))
    .with(false, () => authActionGrant(deps, params))
    .exhaustive();
}
