import { makeHttpClient } from '@repo/client/client';
import { Errors } from '@repo/errors/universal';
import { GLOBAL } from './global.constants';

export function globalDriverClient(door: (request: Request) => Promise<Response>) {
  return makeHttpClient(() => ({ url: `${GLOBAL.socketOrigin}/rpc`, fetch: (request, init) => door(new Request(request, init)) }));
}

export async function globalDriverAvatar(daemonUrl: string, src: string): Promise<File> {
  const response = await fetch(new URL(src, daemonUrl), { signal: AbortSignal.timeout(10_000) });

  if (!response.ok) {
    throw new Errors.SERVER_UNREACHABLE({ internal: `The template answered ${response.status} for ${src}` });
  }

  return new File([await response.arrayBuffer()], 'avatar.webp', { type: 'image/webp' });
}
