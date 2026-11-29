import { match, P } from 'ts-pattern';
import { z } from 'zod';
import type { HubFixtureCall } from './hub-provisioner.fixture';
import type { HubFixtureConfig } from './hub.fixture';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface HubFixtureDaemonRow {
  slug: string;
  name: string | null;
  email: string | null;
  enabled: boolean;
  advanced: boolean;
  removed: boolean;
}

export interface HubFixturePerson {
  id: string;
  name?: string;
  advanced?: true;
  enabled?: false;
}

const createBody = z.object({
  slug: z.string(),
  name: z.string(),
  email: z.email(),
});

const updateBody = z.object({
  name: z.string().optional(),
  enabled: z.boolean().optional(),
  advanced: z.boolean().optional(),
});

// The Laravel API's /internal routes as the hub calls them, with the hub's token only: logins, the people (a daemon row
// each, the template's without an email) and the admins, kept the way the API keeps them.
export function hubFixtureApi(config: HubFixtureConfig) {
  const calls: HubFixtureCall[] = [];
  const sessions = new Map<string, { email: string; exp: number }>();
  const admins = new Set([config.admin, config.emails.alice]);
  const template: HubFixtureDaemonRow = { slug: 'template', name: 'Template', email: null, enabled: true, advanced: false, removed: false };
  let daemons: HubFixtureDaemonRow[] = [];

  const person = (email: string) => daemons.find((row) => row.email === email.toLowerCase() && !row.removed);
  const current = (slug: string) => daemons.find((row) => row.slug === slug && row.email !== null && !row.removed);

  const setPeople = (people: Record<string, HubFixturePerson>) => {
    const removed = daemons.filter((row) => row.removed);

    daemons = [template, ...removed, ...Object.entries(people).map(([email, { id, name, advanced, enabled }]) => ({
      slug: id,
      name: name ?? null,
      email,
      enabled: enabled ?? true,
      advanced: advanced === true,
      removed: false,
    }))];
  };

  const handle = (request: IncomingMessage, response: ServerResponse, body: string) => {
    const reply = (status: number, answer: object) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
    const url = request.url ?? '';

    calls.push({
      method: request.method ?? '',
      url,
      headers: request.headers,
      body,
    });

    if (request.headers.authorization !== `Bearer ${config.accountsToken}`) {
      reply(401, { message: 'Unauthenticated.' });
      return;
    }

    const token = /(?:^|;\s*)vinci_session=([^;]*)/u.exec(request.headers.cookie ?? '')?.[1] ?? '';
    const session = sessions.get(token);
    const isLive = session !== undefined && session.exp > Date.now() / 1000;
    const [, , kind = '', key = '', suffix = ''] = url.split('/').map(decodeURIComponent);
    const json = () => z.json().parse(body === '' ? {} : JSON.parse(body));

    match({
      method: request.method,
      kind,
      key,
      suffix,
    })
      .with({
        method: 'GET',
        kind: 'session',
        key: '',
      }, () => {
        if (!isLive) {
          reply(401, { message: 'Unauthenticated.' });
          return;
        }

        const row = person(session.email);

        reply(200, {
          email: session.email,
          expires_at: session.exp,
          admin: admins.has(session.email.toLowerCase()),
          daemon: row ? { slug: row.slug, name: row.name, enabled: row.enabled, advanced: row.advanced } : null,
        });
      })
      .with({
        method: 'POST',
        kind: 'session',
        key: 'password',
      }, () => (isLive ? reply(200, { changed: true }) : reply(401, { message: 'Unauthenticated.' })))
      .with({
        method: 'GET',
        kind: 'daemons',
        key: '',
      }, () => reply(200, { daemons }))
      .with({
        method: 'POST',
        kind: 'daemons',
        key: '',
      }, () => {
        const input = createBody.parse(json());

        if (daemons.some((row) => row.slug === input.slug)) {
          reply(409, { error: 'slug_taken' });
          return;
        }

        if (person(input.email)) {
          reply(409, { error: 'email_taken' });
          return;
        }

        const row = { ...input, enabled: true, advanced: false, removed: false };

        daemons.push(row);
        reply(201, {
          daemon: row,
          created: true,
          password: 'hub-test-new-password',
        });
      })
      .with({
        method: 'PATCH',
        kind: 'daemons',
        key: P.string,
      }, ({ key: slug }) => {
        const row = current(slug);

        if (!row) {
          reply(404, { error: 'not_found' });
          return;
        }

        const changes = updateBody.parse(json());

        Object.assign(row, changes);
        reply(200, { daemon: row });
      })
      .with({
        method: 'DELETE',
        kind: 'daemons',
        key: P.string,
      }, ({ key: slug }) => {
        const row = current(slug);

        if (!row) {
          reply(404, { error: 'not_found' });
          return;
        }

        Object.assign(row, {
          email: null,
          enabled: false,
          removed: true,
        });
        reply(200, { removed: true });
      })
      .with({
        method: 'POST',
        kind: 'daemons',
        suffix: 'undo',
      }, ({ key: slug }) => {
        daemons = daemons.filter((row) => row.slug !== slug);
        reply(200, { undone: true });
      })
      .with({
        method: 'GET',
        kind: 'admins',
        key: '',
      }, () => reply(200, { admins: [...admins].sort() }))
      .with({
        method: 'PUT',
        kind: 'admins',
        key: P.string,
      }, ({ key: email }) => {
        if (!z.email().safeParse(email).success) {
          reply(422, { message: 'Not an email address.' });
          return;
        }

        admins.add(email.toLowerCase());
        reply(200, { created: false });
      })
      .with({
        method: 'DELETE',
        kind: 'admins',
        key: P.string,
      }, ({ key: email }) => match({ isAdmin: admins.has(email), isLast: admins.size === 1 })
        .with({ isAdmin: false }, () => reply(404, { error: 'not_admin' }))
        .with({ isLast: true }, () => reply(409, { error: 'last_admin' }))
        .otherwise(() => {
          admins.delete(email);
          reply(200, { removed: true });
        }))
      .with({
        method: 'POST',
        kind: 'users',
        suffix: 'password',
      }, () => reply(200, { password: 'hub-test-new-password' }))
      .otherwise(() => reply(404, { message: 'Not found.' }));
  };

  return {
    calls,
    sessions,
    admins,
    daemons: () => daemons,
    setPeople,
    handle,
  };
}
