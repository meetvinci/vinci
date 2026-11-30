import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apiStart, apiStop } from 'vinci/scripts/api';
import { assert } from 'vitest';
import { z } from 'zod';
import type { Server } from 'node:net';
import type { TestProject } from 'vitest/node';

// Below 32768, so outside the ephemeral ranges of Linux (32768-60999) and macOS (49152-65535): an outgoing connection never takes one of these ports.
const HUB_PORTS_FIRST = 20_000;
const HUB_PORTS_LAST = 32_700;
// Ten ports per suite, room for nine suites; the last ten hold the Laravel API (offset 90) and its PostgreSQL (91).
const HUB_PORTS_SIZE = 100;
const HUB_PORTS_SUITES = 9;
const HUB_PORTS_API = 90;
const HUB_DAEMONS = ['alice', 'bob', 'template'] as const;
// The suite of HUB_GLOBAL_FIXTURE (hub.fixture.ts, port offset 20): its daemons keep their plain names as slugs, so the API's template (`template`) and the people its hub saves global settings modes for are theirs.
const HUB_PORTS_GLOBAL_SUITE = 2;

const hubDaemonsListed = z.object({ daemons: z.array(z.object({ slug: z.string(), daemon_token: z.string().nullable() })) });

declare module 'vitest' {
  export interface ProvidedContext {
    hubPortBase: number;
    // The real Laravel API every test daemon keeps its data in, and each daemon's token by `<suite hub port>-<name>`.
    hubApi: { url: string; internalToken: string; tokens: Record<string, string> };
  }
}

function hubPortsHold(port: number): Promise<Server | null> {
  const server = createServer();

  return new Promise((done) => {
    server.once('error', () => done(null));
    server.listen(port, '127.0.0.1', () => done(server));
  });
}

async function hubPortsBlock(attempt: number): Promise<number> {
  const base = HUB_PORTS_FIRST + Math.floor(Math.random() * ((HUB_PORTS_LAST - HUB_PORTS_FIRST) / HUB_PORTS_SIZE)) * HUB_PORTS_SIZE;
  const held = await Promise.all(Array.from({ length: HUB_PORTS_SIZE }, (_, offset) => hubPortsHold(base + offset)));

  await Promise.all(held.map((server) => new Promise((done) => {
    if (server) {
      server.close(done);
    } else {
      done(null);
    }
  })));

  if (held.every(Boolean)) {
    return base;
  }

  if (attempt >= 20) {
    assert.fail(`No free block of ${HUB_PORTS_SIZE} ports between ${HUB_PORTS_FIRST} and ${HUB_PORTS_LAST} on 127.0.0.1 after 20 tries`);
  }

  return hubPortsBlock(attempt + 1);
}

// One free block per run, so the hub suites never share a port with each other or with another run that already listens.
// The run's API gets one daemon row per test daemon (no person, so no data server, as before), each with its own token.
export default async function hubPortsSetup(project: TestProject): Promise<() => Promise<void>> {
  const base = await hubPortsBlock(0);
  const port = base + HUB_PORTS_API;
  const data = await mkdtemp(join(tmpdir(), 'vinci-hub-api-'));

  const stop = async () => {
    await apiStop(port);
    await rm(data, { recursive: true, force: true });
  };

  try {
    const api = await apiStart({ port, data });
    const keys = new Map(Array.from({ length: HUB_PORTS_SUITES }, (_, suite) => HUB_DAEMONS.map((name): [string, string] => [suite === HUB_PORTS_GLOBAL_SUITE ? name : `${base + suite * 10}-${name}`, `${base + suite * 10}-${name}`])).flat());
    // The migration already made the `template` row.
    const slugs = [...keys.keys()].filter((slug) => slug !== 'template');

    await api.sql(`INSERT INTO daemons (id, slug, name, created_at, updated_at) SELECT gen_random_uuid(), slug, slug, now(), now() FROM unnest(ARRAY['${slugs.join("','")}']) AS slug`);

    const { daemons } = hubDaemonsListed.parse(JSON.parse(await api.artisan(['vinci:daemons'])));
    const tokens = Object.fromEntries(daemons.flatMap(({ slug, daemon_token: token }) => (token && keys.has(slug) ? [[keys.get(slug), token]] : [])));

    project.provide('hubPortBase', base);
    project.provide('hubApi', {
      url: api.url,
      internalToken: api.internalToken,
      tokens,
    });
  } catch (error) {
    await stop();
    throw error;
  }

  return stop;
}
