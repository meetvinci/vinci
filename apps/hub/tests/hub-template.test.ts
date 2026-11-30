import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { describe, expect } from 'vitest';
import { z } from 'zod';
import { hubAdminTestKit } from './support/hub-admin.fixture';
import { HUB_TEMPLATE_FIXTURE } from './support/hub.fixture';

const SUGGESTED = { name: 'Suggested', handle: 'suggested', modelProvider: 'anthropic', modelId: 'claude-opus-5-5', thinkingLevel: 'medium', instructions: 'Team instructions' };
const { it, get: hubAdminTestGet, read: hubAdminTestRead, write: hubAdminTestWrite } = hubAdminTestKit(HUB_TEMPLATE_FIXTURE);

// The template daemon as the admin's forms and the suggested bots use it, apart from the global settings its rows hold (hub-global.test.ts).
describe('the template workspace', () => {
  const relay = (token: string, user: string, procedure: string, input?: object) => hubAdminTestWrite(token, `/admin/api/users/${user}/rpc/${procedure}`, {
    body: { json: input ?? null },
    headers: { 'x-bots-protocol': '1' },
  });

  it("serves the template's bot avatars to admins only", async ({ tokens }) => {
    const created = await relay(tokens.root, 'template', 'bots/create', {
      name: 'Avatar template',
      handle: 'avatartemplate',
      modelProvider: 'anthropic',
      modelId: 'claude-opus-5-5',
      thinkingLevel: 'medium',
    });

    const { id } = z.object({ json: z.object({ id: z.uuid() }) }).parse(created.json).json;
    const own = await hubAdminTestGet(`/admin/api/users/template/avatars/bots/${id}.png`, tokens.root);
    const refused = await hubAdminTestGet(`/admin/api/users/template/avatars/bots/${id}.png`, tokens.bob);

    expect(own.status).toBe(200);
    expect(own.headers.get('cache-control')).toBe('private, no-store');
    expect(refused.status).toBe(403);
    expect((await relay(tokens.root, 'template', 'bots/delete', { botId: id })).status).toBe(200);
  });

  it('refuses the copy-only export and import procedures on the relay', async ({ tokens }) => {
    const procedures = ['providers/export', 'providers/import', 'settings/reload', 'workspace/export', 'workspace/import', 'bots/exportFiles', 'bots/importFiles'];
    const responses = await Promise.all(procedures.flatMap((procedure) => ['template', 'alice'].map((user) => relay(tokens.root, user, procedure))));

    expect(responses.map(({ status }) => status)).toEqual(Array.from({ length: procedures.length * 2 }, () => 403));
  });

  it('copies template bots with their own files to a user as new bots', async ({ fixture, tokens }) => {
    const created = await relay(tokens.root, 'template', 'bots/create', SUGGESTED);

    const templateBot = z.object({ json: z.object({ id: z.uuid() }) }).parse(created.json).json.id;

    await writeFile(join(fixture.root, 'template/agents', templateBot, 'AGENTS.md'), 'Suggested bot file');

    const copy = await hubAdminTestWrite(tokens.root, '/admin/api/users/bob/bots/copy', { body: { bots: [templateBot] } });
    const [{ botId }] = z.object({ bots: z.array(z.object({ from: z.uuid(), botId: z.uuid() })) }).parse(copy.json).bots;
    const bot = await relay(tokens.root, 'bob', 'bots/get', { botId });
    const chats = await Promise.all(['bob', 'template'].map(async (user) => relay(tokens.root, user, 'conversation/list')));

    expect(botId).not.toBe(templateBot);
    expect(JSON.stringify(chats)).not.toMatch(/"lastMessage":\{/u);
    expect(bot.json).toMatchObject({ json: { name: 'Suggested', handle: 'suggested', instructions: 'Team instructions' } });
    expect(await readFile(join(fixture.root, 'bob/agents', botId, 'AGENTS.md'), 'utf8')).toBe('Suggested bot file');
  });

  it('never gives a person the template id and fails closed when the API cannot say the global settings modes', async ({ fixture, tokens }) => {
    const created = await hubAdminTestWrite(tokens.root, '/admin/api/users', { body: { name: 'Template', email: 'tpl@team.example' } });

    fixture.api.state.isSectionsBroken = true;
    await fixture.restartHub({});

    const refused = await Promise.all([
      relay(tokens.root, 'bob', 'conversation/configure', { whenBusy: 'interrupt' }),
      hubAdminTestWrite(tokens.root, '/admin/api/users/bob/sections/chat', { method: 'PUT', body: { mode: 'global' } }),
    ]);

    const read = await relay(tokens.root, 'bob', 'conversation/settings');

    fixture.api.state.isSectionsBroken = false;
    await fixture.restartHub({});
    await hubAdminTestWrite(tokens.root, `/admin/api/users/${z.object({ id: z.string() }).parse(created.json).id}`, { method: 'DELETE' });

    expect(created.json).toMatchObject({ id: 'template-2' });
    expect(refused.map(({ status, json }) => ({ status, json }))).toEqual([
      { status: 503, json: { error: 'global_state_unreadable' } },
      { status: 503, json: { error: 'global_state_unreadable' } },
    ]);
    expect(read.status).toBe(200);
  });

  it("writes a stopped person's Chat, Tools and Secrets in sync at a hub start, and leaves their copied sections pending", async ({ fixture, tokens }) => {
    const state = (sync: string) => ({ mode: 'global', sync });

    fixture.api.state.sections = { users: { alice: { models: state('pending'), chat: { ...state('failed'), error: 'an old copy failed' }, tools: state('pending'), secrets: state('pending'), sources: state('in-sync') } } };
    await fixture.stopDaemon('alice');
    await fixture.restartHub({});

    const read = async () => JSON.stringify((await hubAdminTestRead(tokens.root, '/admin/api/users/alice/sections')).json);

    const expected = JSON.stringify({ sections: [
      { id: 'models', mode: 'global', sync: 'pending' },
      { id: 'chat', mode: 'global', sync: 'in-sync' },
      { id: 'tools', mode: 'global', sync: 'in-sync' },
      { id: 'secrets', mode: 'global', sync: 'in-sync' },
      { id: 'sources', mode: 'global', sync: 'pending' },
    ] });

    const until = async (deadline: number): Promise<string> => {
      const sections = await read();

      if (sections === expected || Date.now() > deadline) {
        return sections;
      }

      await sleep(250);

      return until(deadline);
    };

    const sections = await until(Date.now() + 30_000);

    await fixture.restartDaemon('alice');
    fixture.api.state.sections = { users: {} };
    await fixture.restartHub({});

    expect(sections).toBe(expected);
  });
});
