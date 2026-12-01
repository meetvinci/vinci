import { fileRefusal } from '@repo/contracts/universal';
import { Errors } from '@repo/errors/universal';
import { m } from '@repo/i18n/client';
import { match, P } from 'ts-pattern';
import { FILES } from '@/services/files/files.constants';
import { teamXsrfHeaders } from '@/services/team/team.utils';
import type * as FilesTypes from '@/types/files.types';
import type { output, ZodType } from 'zod';

export async function filesRequest<T extends ZodType>({ method, path, body, schema, signal }: FilesTypes.FilesRequest<T>): Promise<output<T>> {
  const response = await fetch(`${FILES.dataPath}${path}`, {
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
    const reason = fileRefusal.safeParse(await response.json().catch(() => null)).data?.message ?? null;

    throw match(response.status)
      .with(401, () => new Errors.UNAUTHORIZED({ internal }))
      .with(403, () => new Errors.FORBIDDEN({ internal }))
      .with(P.union(404, 409, 413, 422), (status) => new Errors.DATA_REFUSED({
        status,
        reason,
        internal,
      }))
      .otherwise(() => new Errors.SERVER_UNREACHABLE({ internal }));
  }

  return schema.parse(response.status === 204 ? null : await response.json());
}

export function filesRequestShouldRetry(failureCount: number, error: Error): boolean {
  return failureCount < 2 && error instanceof Errors.SERVER_UNREACHABLE;
}

export function filesRequestIsMissing(error: Error | null): boolean {
  return error instanceof Errors.DATA_REFUSED && error.data.status === 404;
}

export function filesRequestProblem({ error, failed }: FilesTypes.FilesProblemParams): string {
  return match(error)
    .with(P.instanceOf(Errors.DATA_REFUSED), ({ data }) => match(data.reason)
      .with(P.string, (reason) => m.files_problem_reason({ failed, reason }))
      .otherwise(() => failed))
    .with(P.instanceOf(Errors.UNAUTHORIZED), () => m.files_problem_signed_out({ failed }))
    .with(P.instanceOf(Errors.SERVER_UNREACHABLE), () => m.files_problem_unreachable({ failed }))
    .otherwise(() => failed);
}
