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

const auditBody = z.object({
  by: z.string(),
  kind: z.enum(['read', 'change']),
  action: z.string(),
  detail: z.string().nullish(),
  userId: z.string().nullish(),
  botId: z.string().nullish(),
  conversationId: z.number().nullish(),
  status: z.number(),
});

const startBody = z.object({ version: z.string(), row: z.string().nullable() });

// What a second hub's API shares with the first: logins, admins and people, but none of the hub's own state.
export interface HubFixtureShared {
  sessions: Map<string, { email: string; exp: number }>;
  admins: Set<string>;
  people: { daemons: HubFixtureDaemonRow[] };
}

export interface HubFixtureAuditEntry {
  id: string;
  createdAt: number;
  by: string;
  kind: 'read' | 'change';
  action: string;
  detail: string | null;
  userId: string | null;
  botId: string | null;
  conversationId: number | null;
  status: number;
}

// The value of a login's `XSRF-TOKEN` cookie, which a browser sends back as `X-XSRF-TOKEN`.
export function hubFixtureXsrf(token: string): string {
  return `xsrf-${token}`;
}

// The Laravel API's /internal routes as the hub calls them, with the hub's token only: logins, the people (a daemon row
// each, the template's without an email), the admins and the hub's own state (pins, global settings modes, people to
// adopt, the start sync, the audit trail), kept the way the API keeps them; and its data routes, with the login cookie.
export function hubFixtureApi(config: HubFixtureConfig, shared?: HubFixtureShared) {
  const calls: HubFixtureCall[] = [];
  const template: HubFixtureDaemonRow = { slug: 'template', name: 'Template', email: null, enabled: true, advanced: false, removed: false };

  const { sessions, admins, people } = shared ?? {
    sessions: new Map<string, { email: string; exp: number }>(),
    admins: new Set([config.admin, config.emails.alice]),
    people: { daemons: [template] },
  };

  const pins = new Map<string, string>();
  const uploads: { filename: string; size: number }[] = [];
  const fresh = new Set<string>();
  const audit: HubFixtureAuditEntry[] = [];

  const state = {
    sections: z.json().parse({ users: {} }),
    isSectionsBroken: false,
    isAuditBroken: false,
    startSync: startBody.nullable().parse(null),
  };

  const person = (email: string) => people.daemons.find((row) => row.email === email.toLowerCase() && !row.removed);
  const current = (slug: string) => people.daemons.find((row) => row.slug === slug && row.email !== null && !row.removed);

  // Ordered like the API's UUIDv7 ids, so a later entry sorts after an earlier one.
  const auditId = () => `00000000-0000-7000-8000-${String(audit.length + 1).padStart(12, '0')}`;

  const setPeople = (next: Record<string, HubFixturePerson>) => {
    people.daemons = [template, ...people.daemons.filter((row) => row.removed), ...Object.entries(next).map(([email, { id, name, advanced, enabled }]) => ({
      slug: id,
      name: name ?? null,
      email,
      enabled: enabled ?? true,
      advanced: advanced === true,
      removed: false,
    }))];
  };

  // The API's data routes as the hub's relay reaches them: the browser's login cookie and no hub token, and Laravel's
  // CSRF check on a change, which takes `Sec-Fetch-Site: same-origin` or the login's own `X-XSRF-TOKEN`.
  const handleData = (request: IncomingMessage, reply: (status: number, answer: object) => void, isLive: boolean, token: string, body: string) => {
    const isSafe = request.method === 'GET' || request.headers['sec-fetch-site'] === 'same-origin' || request.headers['x-xsrf-token'] === hubFixtureXsrf(token);

    match({
      isLive,
      isSafe,
      method: request.method,
      path: request.url,
    })
      .with({ isLive: false }, () => reply(401, { message: 'Unauthenticated.' }))
      .with({ isSafe: false }, () => reply(419, { message: 'CSRF token mismatch.' }))
      .with({ method: 'GET', path: '/api/files' }, () => reply(200, { data: uploads }))
      .with({ method: 'POST', path: '/api/files' }, () => {
        const upload = z.object({ filename: z.string(), size: z.number() }).parse(JSON.parse(body));

        uploads.push(upload);
        reply(200, { upload_url: '/api/files/upload-content', upload_token: 'ticket' });
      })
      // The data model's routes answer what reached them, so a test can see the path and query as relayed.
      .when(({ path }) => /^\/api\/(?:schema|tables|fields|relations|entries)(?:[/?]|$)/u.test(path ?? ''), ({ method, path }) => reply(200, { data: { method, path } }))
      .otherwise(() => reply(404, { message: 'Not found.' }));
  };

  const handle = (request: IncomingMessage, response: ServerResponse, body: string) => {
    const reply = (status: number, answer: object) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
    const url = new URL(request.url ?? '/', 'http://api');
    const token = /(?:^|;\s*)vinci_session=([^;]*)/u.exec(request.headers.cookie ?? '')?.[1] ?? '';
    const session = sessions.get(token);
    const isLive = session !== undefined && session.exp > Date.now() / 1000;

    calls.push({
      method: request.method ?? '',
      url: request.url ?? '',
      headers: request.headers,
      body,
    });

    if (url.pathname.startsWith('/api/')) {
      handleData(request, reply, isLive, token, body);
      return;
    }

    if (request.headers.authorization !== `Bearer ${config.accountsToken}`) {
      reply(401, { message: 'Unauthenticated.' });
      return;
    }

    const [, , kind = '', key = '', suffix = ''] = url.pathname.split('/').map(decodeURIComponent);
    const search = (name: string) => url.searchParams.get(name);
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
      }, () => reply(200, { daemons: people.daemons.map((row) => ({ ...row, new: fresh.has(row.slug) })) }))
      .with({
        method: 'POST',
        kind: 'daemons',
        key: '',
      }, () => {
        const input = createBody.parse(json());

        if (people.daemons.some((row) => row.slug === input.slug)) {
          reply(409, { error: 'slug_taken' });
          return;
        }

        if (person(input.email)) {
          reply(409, { error: 'email_taken' });
          return;
        }

        const row = { ...input, enabled: true, advanced: false, removed: false };

        people.daemons.push(row);
        reply(201, {
          daemon: { ...row, new: false },
          created: true,
          password: 'hub-test-new-password',
        });
      })
      .with({
        method: 'POST',
        kind: 'daemons',
        suffix: 'undo',
      }, () => {
        people.daemons.filter((row) => row.slug === key).forEach((row) => Object.assign(row, {
          email: null,
          enabled: false,
          removed: true,
        }));
        reply(200, { undone: true });
      })
      .with({
        method: P.union('PATCH', 'DELETE'),
        kind: 'daemons',
        key: P.string.minLength(1),
      }, ({ method }) => {
        const row = current(key);

        if (!row) {
          reply(404, { error: 'not_found' });
          return;
        }

        if (method === 'PATCH') {
          Object.assign(row, updateBody.parse(json()));
          reply(200, { daemon: { ...row, new: fresh.has(row.slug) } });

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
        method: 'GET',
        kind: 'admins',
        key: '',
      }, () => reply(200, { admins: [...admins].sort() }))
      .with({ method: 'PUT', kind: 'admins' }, () => {
        if (!z.email().safeParse(key).success) {
          reply(422, { message: 'Not an email address.' });
          return;
        }

        admins.add(key.toLowerCase());
        reply(200, { created: false });
      })
      .with({ method: 'DELETE', kind: 'admins' }, () => match({ isAdmin: admins.has(key), isLast: admins.size === 1 })
        .with({ isAdmin: false }, () => reply(404, { error: 'not_admin' }))
        .with({ isLast: true }, () => reply(409, { error: 'last_admin' }))
        .otherwise(() => {
          admins.delete(key);
          reply(200, { removed: true });
        }))
      .with({
        method: 'POST',
        kind: 'users',
        suffix: 'password',
      }, () => reply(200, { password: 'hub-test-new-password' }))
      .with({ method: 'GET', kind: 'pins' }, () => reply(200, { pins: Object.fromEntries(pins) }))
      .with({ method: 'PUT', kind: 'pins' }, () => {
        const { server_id: serverId } = z.object({ server_id: z.uuid() }).parse(json());
        const isTaken = [...pins].some(([other, pinned]) => pinned === serverId && other !== key) || (pins.has(key) && pins.get(key) !== serverId);

        if (isTaken) {
          reply(409, { error: 'server_id_taken' });
          return;
        }

        pins.set(key, serverId);
        reply(200, { pinned: true });
      })
      .with({ method: 'GET', kind: 'sections' }, () => (state.isSectionsBroken ? reply(500, {}) : reply(200, z.object({}).loose().parse(state.sections))))
      .with({ method: 'PUT', kind: 'sections' }, () => {
        state.sections = json();

        match(config.sectionsApi)
          .with(null, () => reply(200, { saved: true }))
          .otherwise(({ url: apiUrl, internalToken }) => void fetch(`${apiUrl}/internal/sections`, {
            method: 'PUT',
            headers: { authorization: `Bearer ${internalToken}`, 'content-type': 'application/json', accept: 'application/json' },
            body,
          }).then(async (saved) => reply(saved.status, await saved.json())));
      })
      .with({ method: 'POST', kind: 'adopted' }, () => {
        z.object({ slugs: z.array(z.string()) }).parse(json()).slugs.forEach((slug) => fresh.delete(slug));
        reply(200, { adopted: true });
      })
      .with({ method: 'GET', kind: 'start-sync' }, () => reply(200, { record: state.startSync }))
      .with({ method: 'PUT', kind: 'start-sync' }, () => {
        state.startSync = startBody.parse(json());
        reply(200, { saved: true });
      })
      .with({
        method: 'POST',
        kind: 'audit',
        key: '',
      }, () => {
        if (state.isAuditBroken) {
          reply(500, {});
          return;
        }

        const entry = auditBody.parse(json());
        const id = auditId();

        audit.push({
          ...entry,
          id,
          createdAt: Date.now(),
          detail: entry.detail ?? null,
          userId: entry.userId ?? null,
          botId: entry.botId ?? null,
          conversationId: entry.conversationId ?? null,
        });
        reply(201, { id });
      })
      .with({
        method: 'GET',
        kind: 'audit',
        key: '',
      }, () => {
        const cursor = search('cursor');

        const entries = [...audit].reverse()
          .filter((entry) => cursor === null || entry.id < cursor)
          .filter((entry) => Object.entries({
            by: entry.by,
            user: entry.userId,
            kind: entry.kind,
          }).every(([name, value]) => search(name) === null || search(name) === value))
          .slice(0, Number(search('limit')));

        reply(200, { entries });
      })
      .with({
        method: 'GET',
        kind: 'audit',
        key: 'last-start',
      }, () => {
        reply(200, { id: [...audit].reverse().find((entry) => entry.by === search('by') && entry.action === 'global/sync')?.id ?? null });
      })
      .otherwise(() => reply(404, { message: 'Not found.' }));
  };

  return {
    calls,
    sessions,
    admins,
    shared: { sessions, admins, people },
    pins,
    uploads,
    fresh,
    audit,
    state,
    daemons: () => people.daemons,
    setPeople,
    handle,
  };
}
