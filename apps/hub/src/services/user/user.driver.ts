import { makeHttpClient } from '@repo/client/client';
import { USER } from './user.constants';

export function userDriverSocket(door: (request: Request) => Promise<Response>) {
  return makeHttpClient(() => ({ url: `${USER.socketOrigin}/rpc`, fetch: (request, init) => door(new Request(request, init)) }));
}
