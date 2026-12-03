import { dataRefusal } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { m } from '@repo/i18n/client';
import { match, P } from 'ts-pattern';
import { teamXsrfHeaders } from '@/services/team/team.utils';
import type * as DataTypes from '@/types/data.types';
import type { output, ZodType } from 'zod';

export async function dataRequest<T extends ZodType>({ method, path, body, schema, signal }: DataTypes.DataRequest<T>): Promise<output<T>> {
  const response = await fetch(`/hub/data/${path}`, {
    method,
    headers: { 'accept': 'application/json', 'content-type': 'application/json', ...teamXsrfHeaders() },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    redirect: 'manual',
    signal,
  }).catch((error: unknown) => {
    throw match(error)
      .when(() => signal?.aborted === true, (cause) => cause)
      .otherwise((cause) => new Errors.SERVER_UNREACHABLE({ internal: `The hub did not answer ${method} ${path}`, cause }));
  });

  if (!response.ok) {
    const internal = `The data API answered ${String(response.status)} to ${method} ${path}`;
    const refusal = dataRefusal.safeParse(await response.json().catch(() => null)).data;

    throw match(response.status)
      .with(401, () => new Errors.UNAUTHORIZED({ internal }))
      .with(403, () => new Errors.FORBIDDEN({ internal }))
      .with(P.union(404, 409, 413, 422), (status) => new Errors.DATA_REFUSED({
        status,
        reason: refusal?.message ?? null,
        path: Object.keys(refusal?.errors ?? {}).at(0),
        fields: refusal?.fields,
        internal,
      }))
      .otherwise(() => new Errors.SERVER_UNREACHABLE({ internal }));
  }

  return schema.parse(response.status === 204 ? null : await response.json());
}

export function dataRequestShouldRetry(failureCount: number, error: Error): boolean {
  return failureCount < 2 && error instanceof Errors.SERVER_UNREACHABLE;
}

export function dataRequestIsMissing(error: Error | null): boolean {
  return error instanceof Errors.DATA_REFUSED && error.data.status === 404;
}

export function dataRequestProblem({ error, failed }: DataTypes.DataProblemParams): string {
  return match(error)
    .with(P.instanceOf(Errors.DATA_REFUSED), ({ data }) => match(data.reason)
      .with(P.string, (reason) => m.data_problem_reason({ failed, reason }))
      .otherwise(() => failed))
    .with(P.instanceOf(Errors.UNAUTHORIZED), () => m.data_problem_signed_out({ failed }))
    .with(P.instanceOf(Errors.SERVER_UNREACHABLE), () => m.data_problem_unreachable({ failed }))
    .otherwise(() => failed);
}
