import { makeHttpClient } from '@repo/client/client';
import { setTimeout as sleep } from 'node:timers/promises';
import { describe, expect } from 'vitest';
import { z } from 'zod';
import { hubAdminTestKit } from './support/hub-admin.fixture';
import { hubFixtureXsrf } from './support/hub-api.fixture';
import { HUB_ADMIN_FIXTURE, hubFixtureCookie } from './support/hub.fixture';

const { hub, publicOrigin, byHand, emails, admin, accountsToken } = HUB_ADMIN_FIXTURE;

const {
  it,
  get: hubAdminTestGet,
  read: hubAdminTestRead,
  write: hubAdminTestWrite,
  pair: hubAdminTestPair,
  person: hubAdminTestPerson,
} = hubAdminTestKit(HUB_ADMIN_FIXTURE);

const webEcho = z.object({ path: z.string(), headers: z.record(z.string(), z.union([z.string(), z.array(z.string())])) });

describe('admin access', () => {
  it.for([
    ['root', '/admin', 200],
    ['root', '/admin/users/alice', 200],
    ['root', '/assets/app.js', 200],
    ['root', '/admin/api/me', 200],
    ['root', '/health', 403],
    ['root', '/hub/pair', 403],
    ['root', '/connect', 403],
    ['root', '/rooms', 403],
    ['bob', '/admin', 403],
    ['bob', '/admin/api/me', 403],
    ['bob', '/admin/api/users', 403],
    ['bob', '/health', 200],
    ['alice', '/admin', 200],
    ['alice', '/admin/api/me', 200],
    ['alice', '/health', 200],
  ] as const)('gives %s on %s a %i', async ([who, path, status], { tokens }) => {
    expect((await hubAdminTestGet(path, tokens[who])).status).toBe(status);
  });

  it.for(['/admin', '/admin/api/me', '/admin/api/users/alice/rpc/server/info'])('answers 401 without a token on %s', async (path) => {
    expect((await hubAdminTestGet(path)).status).toBe(401);
  });

  it('sends admin pages to the web app with the login cookie, and other /admin paths nowhere', async ({ tokens }) => {
    const page = webEcho.parse(await (await hubAdminTestGet('/admin/users?x=1', tokens.root)).json());
    const me = await hubAdminTestRead(tokens.root, '/admin/api/me');
    const unknown = await Promise.all(['/admin/api/nope', '/adminx', '/admin/api'].map((path) => hubAdminTestGet(path, tokens.alice)));

    expect(page.path).toBe('/admin/users?x=1');
    expect(page.headers.cookie).toBe(hubFixtureCookie(tokens.root));
    expect(me.json).toEqual({
      email: admin,
      version: 'dev',
      hasWorkspace: false,
    });
    expect(unknown.map(({ status }) => status)).toEqual([404, 404, 404]);
  });

  it('tells an admin whether their login has a workspace, which the panel needs to open the app', async ({ tokens }) => {
    expect((await hubAdminTestRead(tokens.alice, '/admin/api/me')).json).toMatchObject({ email: emails.alice, hasWorkspace: true });
  });

  it('tells a person their name from the API, which the sidebar shows', async ({ tokens }) => {
    expect((await hubAdminTestRead(tokens.alice, '/hub/whoami')).json).toMatchObject({ email: emails.alice, name: 'Alice Example' });
  });

  it.for([
    ['eve', 'eve@team.example', '/', 'No workspace for this email'],
    ['eve', 'eve@team.example', '/admin/users', 'This page is for admins'],
    ['bob', emails.bob, '/admin', 'This page is for admins'],
  ] as const)('shows %s (%s) on %s a page that says %s', async ([who, email, path, title], { tokens }) => {
    const page = await hubAdminTestGet(path, tokens[who], { accept: 'text/html,application/xhtml+xml' });
    const api = await hubAdminTestGet(path, tokens[who]);
    const html = await page.text();

    expect(page.status).toBe(403);
    expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(html).toContain(`<h1>${title}</h1>`);
    expect(html).toContain(`<b>${email}</b>`);
    expect(api.status).toBe(403);
    expect(await api.text()).toBe('');
  });

  it('sends an admin who is not a user from a workspace page to the admin panel', async ({ tokens }) => {
    const page = await hubAdminTestGet('/rooms', tokens.root, { accept: 'text/html' });
    const api = await hubAdminTestGet('/rooms', tokens.root);

    expect(page.status).toBe(303);
    expect(page.headers.get('location')).toBe('/admin');
    expect(api.status).toBe(403);
  });

  it('refuses an admin write without a same-origin Origin and a JSON or Vinci header', async ({ tokens }) => {
    const cases: Record<string, string>[] = [{ origin: '' }, { origin: 'https://evil.example' }, { 'content-type': 'text/plain' }];
    const responses = await Promise.all(cases.map((headers) => hubAdminTestWrite(tokens.root, '/admin/api/admins', { body: { email: 'mallory@team.example' }, headers })));

    const { json } = await hubAdminTestRead(tokens.root, '/admin/api/admins');

    expect(responses.map(({ status }) => status)).toEqual([403, 403, 403]);
    expect(JSON.stringify(json)).not.toContain('mallory');
  });
});

describe('admin list', () => {
  it('adds and removes admins in the API and keeps the last admin', async ({ fixture, tokens }) => {
    const added = await hubAdminTestWrite(tokens.root, '/admin/api/admins', { body: { email: 'Carol@Team.Example' } });
    const listed = await hubAdminTestRead(tokens.root, '/admin/api/admins');
    const put = fixture.api.calls.filter((call) => call.method === 'PUT' && call.url.startsWith('/internal/admins/')).at(-1);
    const invalid = await hubAdminTestWrite(tokens.root, '/admin/api/admins', { body: { email: 'not-an-email' } });
    const remove = (email: string) => hubAdminTestWrite(tokens.root, `/admin/api/admins/${encodeURIComponent(email)}`, { method: 'DELETE' });
    const removals = [await remove('carol@team.example'), await remove(emails.alice), await remove(admin)];
    const stored = [...fixture.api.admins];
    const restored = await hubAdminTestWrite(tokens.root, '/admin/api/admins', { body: { email: emails.alice } });

    expect(added.json).toEqual({ email: 'carol@team.example' });
    expect(listed.json).toEqual({ admins: [{ email: emails.alice }, { email: 'carol@team.example' }, { email: admin }] });
    expect(put).toMatchObject({ url: '/internal/admins/carol%40team.example', headers: { authorization: `Bearer ${accountsToken}` } });
    expect(invalid.status).toBe(422);
    expect(removals.map(({ status }) => status)).toEqual([200, 200, 409]);
    expect(stored).toEqual([admin]);
    expect(restored.status).toBe(200);
  });
});

describe('admin users', () => {
  it('lists, creates, updates and removes users in the API and applies each through the provisioner', async ({ fixture, tokens }) => {
    const create = (name: string, email: string) => hubAdminTestWrite(tokens.root, '/admin/api/users', { body: { name, email } });
    const listed = await hubAdminTestRead(tokens.root, '/admin/api/users');
    const carol = await create('Carol Doe', 'carol@team.example');
    const second = await create('Alice', 'alice2@team.example');
    const duplicate = await create('Carol', 'carol@team.example');
    const advanced = await hubAdminTestWrite(tokens.root, '/admin/api/users/carol-doe', { method: 'PATCH', body: { advanced: true } });
    const updated = await hubAdminTestWrite(tokens.root, '/admin/api/users/carol-doe', { method: 'PATCH', body: { enabled: false } });
    const patch = fixture.api.calls.filter((call) => call.method === 'PATCH' && call.url === '/internal/daemons/carol-doe').at(-1);
    const applied = fixture.provisioner.filter((call) => call.method === 'POST' && call.url === '/apply').map((call) => call.body);
    const audit = await hubAdminTestRead(tokens.root, '/admin/api/audit?user=carol-doe');
    const removed = await hubAdminTestWrite(tokens.root, '/admin/api/users/carol-doe', { method: 'DELETE' });

    await hubAdminTestWrite(tokens.root, '/admin/api/users/alice-2', { method: 'DELETE' });

    expect(listed.json).toEqual({
      users: [
        {
          id: 'alice',
          name: 'Alice Example',
          email: emails.alice,
          enabled: true,
          advanced: false,
          state: 'running',
        },
        {
          id: 'bob',
          name: 'bob',
          email: emails.bob,
          enabled: true,
          advanced: false,
          state: 'running',
        },
      ],
    });
    expect(carol.json).toEqual({
      id: 'carol-doe',
      name: 'Carol Doe',
      email: 'carol@team.example',
      enabled: true,
      advanced: false,
      state: 'running',
      password: 'hub-test-new-password',
      bots: [],
    });
    expect(second.json).toMatchObject({ id: 'alice-2' });
    expect(duplicate.status).toBe(409);
    expect(advanced.json).toMatchObject({ id: 'carol-doe', advanced: true });
    expect(updated.json).toMatchObject({
      id: 'carol-doe',
      enabled: false,
      advanced: true,
    });
    expect(JSON.parse(patch?.body ?? '')).toEqual({ enabled: false });
    expect(applied).toEqual(expect.arrayContaining([JSON.stringify({ id: 'carol-doe' }), JSON.stringify({ id: 'alice-2' })]));
    expect(audit.json).toMatchObject({ entries: expect.arrayContaining([expect.objectContaining({
      action: 'users/advanced',
      detail: 'on',
      userId: 'carol-doe',
      status: 200,
    })]) });
    expect(removed.json).toEqual({ removed: true });
    expect(fixture.api.calls.some((call) => call.method === 'DELETE' && call.url === '/internal/daemons/carol-doe')).toBe(true);
    expect(fixture.api.daemons().find((row) => row.slug === 'carol-doe')).toMatchObject({ removed: true, email: null });
  });

  it("revokes a user's devices when an admin resets their password, so their notifications stop", async ({ tokens }) => {
    const device = await hubAdminTestPerson(tokens.bob);
    const before = await device.devices.list();
    const reset = await hubAdminTestWrite(tokens.root, '/admin/api/users/bob/password');

    expect(before.length).toBeGreaterThan(0);
    expect(reset.json).toEqual({ password: 'hub-test-new-password' });
    await expect(device.devices.list()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('answers 501 to user changes without a provisioner and lists the people without their state', async ({ tokens }) => {
    const created = await hubAdminTestWrite(tokens.root, '/admin/api/users', { body: { name: 'Carol', email: 'carol@team.example' }, base: byHand });
    const listed = await hubAdminTestRead(tokens.root, '/admin/api/users', byHand);

    const added = await hubAdminTestWrite(tokens.root, '/admin/api/admins', { body: { email: 'carol@team.example' }, base: byHand });

    expect(created.status).toBe(501);
    expect(created.json).toEqual({ error: 'provisioner_not_configured' });
    expect(listed.json).toMatchObject({
      users: [
        { id: 'alice', email: emails.alice, state: 'unknown' },
        { id: 'bob', email: emails.bob, state: 'unknown' },
      ],
    });
    expect(added.json).toEqual({ email: 'carol@team.example' });
  });
});

describe('people apply created', () => {
  const relay = async (token: string, user: string, procedure: string, input?: object) => (await hubAdminTestWrite(token, `/admin/api/users/${user}/rpc/${procedure}`, {
    body: { json: input ?? null },
    headers: { 'x-bots-protocol': '1' },
  })).json;

  async function until(check: () => Promise<boolean>, deadline = Date.now() + 15_000): Promise<boolean> {
    if (await check() || Date.now() > deadline) {
      return check();
    }

    await sleep(250);

    return until(check, deadline);
  }

  it('makes them follow every section and get a template key, and leaves people with data alone', async ({ fixture, tokens }) => {
    const sessionView = z.object({ json: z.object({ id: z.uuid(), prompt: z.object({ id: z.uuid() }).optional() }) });
    const following = JSON.stringify(['chat', 'models', 'secrets', 'sources', 'tools'].map((section) => `${section}:global:in-sync`));
    const sectionState = z.object({ users: z.record(z.string(), z.record(z.string(), z.object({ mode: z.string(), sync: z.string() }))) });
    const state = async () => sectionState.parse(await Promise.resolve(fixture.api.state.sections)).users;
    const modes = async (id: string) => JSON.stringify(Object.entries((await state())[id] ?? {}).map(([section, { mode, sync }]) => `${section}:${mode}:${sync}`).sort());
    const hasOpenai = async (id: string) => JSON.stringify(await relay(tokens.root, id, 'models/list')).includes('"provider":"openai"');
    const session = async (id: string) => sessionView.parse(await relay(tokens.root, 'template', 'providers/session', { id })).json;

    fixture.api.state.sections = { users: {} };
    await fixture.restartHub({});

    const bobBefore = await relay(tokens.root, 'bob', 'conversation/settings');

    fixture.api.fresh.add('alice');

    const isAliceFollowing = await until(async () => (await modes('alice')) === following);
    const login = sessionView.parse(await relay(tokens.root, 'template', 'providers/login', { providerId: 'openai', authType: 'api_key' })).json;
    const isAsked = await until(async () => (await session(login.id)).prompt !== undefined);

    await relay(tokens.root, 'template', 'providers/complete', {
      id: login.id,
      promptId: (await session(login.id)).prompt?.id,
      answer: 'dummy-openai-template-key',
    });

    const aliceHasKey = await until(async () => hasOpenai('alice'));
    const bob = { state: (await state()).bob, hasKey: await hasOpenai('bob'), settings: await relay(tokens.root, 'bob', 'conversation/settings') };

    await hubAdminTestWrite(tokens.root, '/admin/api/users/alice/sections/tools', { method: 'PUT', body: { mode: 'overridden' } });
    fixture.api.fresh.add('alice');
    fixture.api.fresh.add('bob');

    const isBobFollowing = await until(async () => (await modes('bob')) === following);
    const bobHasKeyLater = await until(async () => hasOpenai('bob'));

    expect([isAliceFollowing, isAsked, aliceHasKey]).toEqual([true, true, true]);
    expect(bob).toEqual({
      state: undefined,
      hasKey: false,
      settings: bobBefore,
    });
    expect([isBobFollowing, bobHasKeyLater]).toEqual([true, true]);
    expect(await modes('alice')).toContain('tools:overridden:in-sync');
  });

  it('adopts a person once, so older global settings modes never put them back on global', async ({ fixture, tokens }) => {
    const aliceModels = z.object({ users: z.object({ alice: z.object({ models: z.object({ mode: z.string() }) }).optional() }).loose() });
    const models = async () => aliceModels.parse(await Promise.resolve(fixture.api.state.sections)).users.alice?.models.mode;

    fixture.api.state.sections = { users: {} };
    await fixture.restartHub({});
    fixture.api.fresh.add('alice');

    const isAdopted = await until(async () => (await models()) === 'global');
    const isConsumed = await until(async () => Promise.resolve(!fixture.api.fresh.has('alice')));

    await hubAdminTestWrite(tokens.root, '/admin/api/users/alice/sections/models', { method: 'PUT', body: { mode: 'overridden' } });

    const overridden = await models();

    fixture.api.state.sections = { users: {} };
    await fixture.restartHub({});
    await sleep(2500);
    await hubAdminTestWrite(tokens.root, '/admin/api/global/sync', { body: { section: 'chat' } });

    expect([isAdopted, isConsumed, overridden]).toEqual([true, true, 'overridden']);
    expect(await models()).toBeUndefined();
  });
});

describe('data relay to the API', () => {
  it("relays a person's reads and writes with the browser's cookie and CSRF proof as sent, and refuses guests, made-up logins and other sites", async ({ fixture }) => {
    // A fresh login: the hub keeps a checked login for 5 s with the browser of its first request.
    const login = await fixture.mint({ email: emails.bob });
    const cookie = `a=1; ${hubFixtureCookie(login)}; XSRF-TOKEN=${hubFixtureXsrf(login)}`;
    const contract = { filename: 'contract.pdf', size: 5 };
    const invoice = { ...contract, filename: 'invoice.pdf' };
    const before = fixture.api.calls.length;

    const data = (path: string, headers: Record<string, string>, body?: object) => fetch(`${hub}/hub/data/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'content-type': 'application/json',
        'origin': publicOrigin,
        'user-agent': 'Browser/1',
        'x-forwarded-for': '203.0.113.7',
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const written = await data('files', { cookie, 'sec-fetch-site': 'same-origin' }, contract);
    const byToken = await data('files', { cookie, 'x-xsrf-token': hubFixtureXsrf(login) }, invoice);
    const read = await data('files', { cookie });

    const refused = await Promise.all([
      data('files', {}),
      data('files', { cookie: hubFixtureCookie('not-a-login') }),
      data('files', {
        cookie,
        'sec-fetch-site': 'same-origin',
        'origin': 'https://evil.example',
      }, contract),
      data('files', { cookie }, contract),
      data('files', { cookie, 'x-xsrf-token': 'wrong' }, contract),
      // The first data model's paths are no longer relayed.
      data('entries', { cookie, 'sec-fetch-site': 'same-origin' }, { table_key: 'company', name: 'Acme' }),
    ]);

    const relayed = fixture.api.calls.slice(before).filter((call) => call.url.startsWith('/api/'));
    const [first, second] = relayed;

    expect([written.status, byToken.status, read.status]).toEqual([200, 200, 200]);
    expect(await read.json()).toEqual({ data: [contract, invoice] });
    expect(refused.map(({ status }) => status)).toEqual([401, 401, 403, 419, 419, 404]);
    expect(relayed.map(({ method, url }) => `${method} ${url}`)).toEqual(['POST /api/files', 'POST /api/files', 'GET /api/files', 'POST /api/files', 'POST /api/files']);

    expect(first.headers).toMatchObject({
      'cookie': hubFixtureCookie(login),
      'sec-fetch-site': 'same-origin',
      'user-agent': 'Browser/1',
      'x-forwarded-for': '203.0.113.7',
    });

    expect(second.headers).toMatchObject({ 'cookie': hubFixtureCookie(login), 'x-xsrf-token': hubFixtureXsrf(login) });
    expect([first.headers['x-xsrf-token'], first.headers.authorization, second.headers['sec-fetch-site']]).toEqual([undefined, undefined, undefined]);
    expect(fixture.api.uploads).toEqual([contract, invoice]);
  });
});

describe('data model relay to the API', () => {
  it('relays the data model paths with the methods each takes, with entry keys as integers, UUIDs or encoded text, and nothing else', async ({ fixture }) => {
    const login = await fixture.mint({ email: emails.bob });
    const cookie = `${hubFixtureCookie(login)}; XSRF-TOKEN=${hubFixtureXsrf(login)}`;
    const before = fixture.api.calls.length;

    const data = (method: string, path: string) => fetch(`${hub}/hub/data/${path}`, {
      method,
      headers: {
        cookie,
        'content-type': 'application/json',
        'origin': publicOrigin,
        'sec-fetch-site': 'same-origin',
      },
      body: method === 'GET' ? undefined : '{}',
    });

    const relayed = [
      ['GET', 'schema'],
      ['GET', 'tables'],
      ['POST', 'tables'],
      ['PATCH', 'tables'],
      ['GET', 'tables/contacts'],
      ['PATCH', 'tables/contacts'],
      ['DELETE', 'tables/contacts'],
      ['POST', 'fields/contacts'],
      ['PATCH', 'fields/contacts'],
      ['PATCH', 'fields/contacts/full_name'],
      ['DELETE', 'fields/contacts/full_name'],
      ['GET', 'relations'],
      ['POST', 'relations'],
      ['GET', 'relations/contacts'],
      ['PATCH', 'relations/contacts/employer'],
      ['GET', 'entries/contacts?fields=id,full_name&limit=50&offset=50&sort=-full_name&filter=%7B%22archived%22%3A%7B%22_eq%22%3Atrue%7D%7D'],
      ['POST', 'entries/contacts'],
      ['PATCH', 'entries/contacts'],
      ['DELETE', 'entries/contacts'],
      ['GET', 'entries/contacts/42'],
      ['PATCH', 'entries/contacts/b3c1c5a2-6a0b-4c4e-9e43-3e4d4b1f1a2c'],
      ['DELETE', `entries/contacts/${encodeURIComponent('Café & co.')}`],
    ];

    const refused = [
      ['DELETE', 'schema'],
      ['PUT', 'tables/contacts'],
      ['GET', 'tables/Contacts'],
      ['GET', 'fields/contacts'],
      ['POST', 'fields/contacts/full_name'],
      ['DELETE', 'relations/contacts/employer'],
      ['POST', 'entries/contacts/42'],
      ['GET', 'entries/contacts/%2e%2e'],
      ['GET', 'entries/contacts/a%2'],
      ['GET', 'entries/contacts/42/name'],
      ['GET', 'tables/contacts/fields'],
    ];

    const answers = await Promise.all(relayed.map(([method, path]) => data(method, path)));
    const refusals = await Promise.all(refused.map(([method, path]) => data(method, path)));
    const calls = fixture.api.calls.slice(before).filter((call) => call.url.startsWith('/api/'));

    expect(answers.map(({ status }) => status)).toEqual(relayed.map(() => 200));
    expect(refusals.map(({ status }) => status)).toEqual(refused.map(() => 404));
    expect(calls.map(({ method, url }) => `${method} ${url}`).sort()).toEqual(relayed.map(([method, path]) => `${method} /api/${path}`).sort());
    expect(await answers.at(-1)?.json()).toEqual({ data: { method: 'DELETE', path: '/api/entries/contacts/Caf%C3%A9%20%26%20co.' } });
  });
});

describe('user removal', () => {
  it("revokes the user's devices before the user is removed", async ({ fixture, tokens }) => {
    const { device, client } = await hubAdminTestPair(tokens.bob);
    const daemon = makeHttpClient(() => ({ url: `${HUB_ADMIN_FIXTURE.daemons.bob}/rpc`, serverId: device.serverId, token: () => device.token }));
    const before = [...await client.devices.list(), ...await daemon.devices.list()];
    const removed = await hubAdminTestWrite(tokens.root, '/admin/api/users/bob', { method: 'DELETE' });

    expect(before.some((row) => row.id === device.device.id)).toBe(true);
    expect(removed.json).toEqual({ removed: true });
    await expect(daemon.devices.list()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(fixture.api.daemons().find((row) => row.slug === 'bob')).toMatchObject({ removed: true });
  });
});
