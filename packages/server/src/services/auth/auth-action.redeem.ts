import { Errors } from '@repo/errors/universal';
import { match, P } from 'ts-pattern';
import { AUTH } from './auth.constants';
import { authTokenCreate, authTokenHash } from './auth.utils';
import type { AuthServiceDeps } from '../../types/auth.types';
import type { AuthRedeemInput } from '@repo/contracts/universal';

export async function authActionRedeem({ store }: AuthServiceDeps, params: AuthRedeemInput) {
  const token = authTokenCreate();
  const now = Date.now();

  const device = await store.pairing.redeem({
    pinHash: await authTokenHash(params.pin),
    now,
    maxFailedAttempts: AUTH.pinFailedAttempts,
    device: { id: crypto.randomUUID(), name: params.name, tokenHash: await authTokenHash(token), createdAt: now },
  });

  return match(device)
    .with(P.nonNullable, ({ id, name, createdAt }) => ({ device: { id, name, createdAt }, token }))
    .otherwise(() => {
      throw new Errors.UNAUTHORIZED();
    });
}
