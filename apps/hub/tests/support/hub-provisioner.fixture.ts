import { match } from 'ts-pattern';
import type { HubFixtureDaemonRow } from './hub-api.fixture';
import type { HubFixtureConfig } from './hub.fixture';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface HubFixtureCall {
  method: string;
  url: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

// The provisioner as the hub calls it: an apply always succeeds, and every enabled daemon the API lists is running, except the ones a test put in `stopped`.
export function hubFixtureProvisioner({ provisionerToken }: HubFixtureConfig, daemons: () => HubFixtureDaemonRow[]) {
  const calls: HubFixtureCall[] = [];
  const stopped = new Set<string>();

  const handle = (request: IncomingMessage, response: ServerResponse, body: string) => {
    const reply = (answer: object) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answer));

    calls.push({
      method: request.method ?? '',
      url: request.url ?? '',
      headers: request.headers,
      body,
    });

    if (request.headers.authorization !== `Bearer ${provisionerToken}`) {
      response.writeHead(401).end();
      return;
    }

    match({ method: request.method, url: request.url })
      .with({ method: 'GET', url: '/states' }, () => reply({ states: Object.fromEntries(daemons().filter((row) => row.enabled).map((row) => [row.slug, stopped.has(row.slug) ? 'stopped' : 'running'])) }))
      .with({ method: 'POST', url: '/apply' }, () => reply({ applied: true }))
      .with({ method: 'DELETE', url: '/admin-password' }, () => reply({ removed: false }))
      .otherwise(() => response.writeHead(404).end());
  };

  return { calls, stopped, handle };
}
