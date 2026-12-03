# Architecture

This file describes how the code is laid out today. It is a description, not a rule: when it and the code disagree, the code is right and this file gets fixed. The rules are in `CLAUDE.md`; daemon, RPC, storage and Pi behaviour are in the [API reference](api.md); the app instance's containers, networks and deployment are in the [team workspace reference](team-workspace.md). Words follow the [glossary](glossary.md).

## 1. How Vinci works

An app instance runs in Docker. Caddy is the edge. The Laravel API (`apps/api`) on PostgreSQL holds the login and Laravel sessions. The hub (`apps/hub`) checks the `vinci_session` cookie with the API and routes each user to their own daemon, which runs in its own container next to that user's sandbox, where the bots' tools run. The template is one more daemon, with no user. One shared web app serves every user and the admin panel. A provisioner applies the users the API lists as containers.

Each daemon serves one owner and runs each bot as a persistent Pi Durable agent with one Pi store. Web, iOS and desktop apps talk oRPC to that daemon through the hub. The desktop app also starts a daemon of its own (`apps/desktop/src/desktop-server.ts`); the native daemon otherwise runs only for development.

Where data lives:

- The API's PostgreSQL: users and admins, the hub's state (pins, section modes, start sync, audit trail), each daemon's rows (`daemon_*` tables: bots, bot preferences and starts, sidebar sections, settings, devices, pairing grants, encrypted credentials, telemetry), the data model (real tables named `_<table key>`, with their `data_tables`, `data_fields` and `data_relations` rows) and the files' records. File contents go to an object store; `apps/indexer` extracts and embeds them for the API's search.
- A user's volume: one Pi store per bot, the bots' files, avatars, `~/.agents` (shared skills, instructions, plugins) and Pi's auth store (`/data/pi`).

The daemon decides most product behaviour and keeps its rows in the API: its `store` service (`packages/server/src/services/store/`) reads every table at start, serves reads from memory and writes over HTTP with the daemon's token. The API also decides some things itself: it validates every field it stores, counts wrong pairing PINs and expiry, refuses a write whose section modes are stale (412), and applies the global settings below.

Laravel owns the data MCP server (`apps/api/app/Mcp/`): bots reach `/internal/mcp` through the hub, external MCP clients reach `/mcp` with OAuth.

### System

```mermaid
flowchart TB
  Web["apps/web<br/>browser"] -->|"/rpc, WebSocket"| Hub
  Mobile["apps/mobile<br/>iOS"] -->|"WebSocket"| Hub
  Desktop["apps/desktop<br/>macOS, Linux"] -->|"its own daemon, or a remote one"| Daemon
  Desktop --> Web
  Web -->|"/hub/data/*"| Hub
  Hub["apps/hub"] -->|"daemon paths"| Daemon
  subgraph Host["One user's daemon"]
    Daemon["apps/daemon<br/>listener, composition"] --> Server["packages/server<br/>product services, RPC"]
    Server --> Runtime["packages/runtime<br/>Pi integration"]
    Runtime --> Stores["one Pi store per bot"]
  end
  Server -->|"its own rows, daemon token, through the hub"| Api["apps/api<br/>PostgreSQL"]
  Runtime -->|"telemetry"| Api
  Hub -->|"/api/* files and data model"| Api
  Api --> Indexer["apps/indexer"]
  Runtime --> Models["model providers"]
  Server -->|"push"| Expo["Expo push service"]
  Server -->|"Web Push"| WebPush["browser push services"]
```

The app instance's containers and networks are drawn in the [team workspace reference](team-workspace.md).

### Who talks to whom

- Apps reach their daemon only through the hub, which picks the daemon from the session's answer. The web app's SSR calls the hub with the request's cookie; the browser uses same-origin `/rpc`.
- The hub reaches the API's `/internal/*` routes with `API_INTERNAL_TOKEN` for sessions, users, admins and its own state.
- The hub relays three things (`apps/hub/src/core/`):
  1. Daemons to the API: a listener on port 47191 (`core-daemon.native.ts`) forwards `/internal/daemon/*`, `/internal/mcp` and `PUT /api/files/upload-content` with the daemon's own token. A daemon's network reaches only the hub.
  2. Signed-in browsers to the API: `/hub/data/*` (`core-data.native.ts`) forwards the Files and data model routes, an allowlist of methods and paths, to the API's `/api/*` with the session cookie.
  3. The admin panel to daemons: `/admin/api/users/<id>/rpc/*` (`core-admin.native.ts`) goes to that daemon's owner socket, the owner-only Unix socket that serves the oRPC router without a device.
- The provisioner manages containers through the Docker socket and runs `php artisan` in the API's container; it calls no API route.

### Global settings

Global settings reach a user's daemon in two ways today:

- Through the API: `GET /internal/daemon/global` answers, for each section the daemon follows (`chat`, `tools`, `secrets`, and the default model of `models`), the template's values, which the daemon's store serves in place of its own (`apps/api/app/DaemonStore/GlobalSettings.php`). Switching a section to overridden copies them into the daemon's own rows.
- Through the hub: for the provider API keys of `models` (`providers.export` and `providers.import`), for `sources` (`workspace.export` and `workspace.import` plus the path lists), and for suggested bots (`bots.exportFiles` and `bots.importFiles`), the hub reads the template's owner socket and writes each user's (`apps/hub/src/services/global/`).

### Layers

Arrows are the workspace dependencies in each `package.json`.

```mermaid
flowchart TB
  Apps["apps/web, apps/mobile"] --> Client["packages/client"]
  Web["apps/web"] --> Ui["packages/ui"]
  Ui --> Client
  Hub["apps/hub"] --> Client
  Client --> Contracts["packages/contracts"]
  Daemon["apps/daemon"] --> Server["packages/server"]
  Daemon --> Ui
  Server --> Runtime["packages/runtime"]
  Server --> Contracts
  Runtime --> Contracts
  Daemon -.-> Proxy["packages/secret-proxy"]
```

The daemon uses `@repo/ui/native` only to serve the artifact embed page at `/embed/*`. `apps/desktop` depends only on env and i18n.

Dependencies point one way: packages do not import apps; `packages/runtime`, the only package that talks to Pi, imports neither server nor client; apps import no server or runtime code and no server env, which keeps server code and secrets out of app bundles. Lint checks part of it: `arch/boundaries-deny` refuses imports into `apps/`, `arch/boundaries-imports` keeps the web app off backend entries, and Fallow refuses import cycles; the rest holds through each package's `package.json` dependencies.

Server and runtime keep their native implementations behind `/native` entries (`entry.native.ts`), injected by the daemon, so their portable `entry.server.ts` can still run on another host such as Workers and Durable Objects. Today the Bun daemon is the only host.

### A turn

```mermaid
flowchart TB
  Submit["app: conversation.submit"] --> Rpc["server rpc: validate input, call the service"]
  Rpc --> Conversation["server conversation service: reconcile bot settings"]
  Conversation --> Pi["runtime: submit to the bot's Pi store with a stable request ID"]
  Pi --> Model["model request"]
  Model -->|"tool call"| Hook["permission hook: bot mode, the user's approvals, judge or ask"]
  Hook --> Tool["Pi, MCP, plugin or bot_ tool"]
  Tool --> Model
  Model --> Commit["Pi commits entries"]
  Commit --> Watch["LiveDoc watch and commit notifications"]
  Watch --> View["app applies view updates"]
```

### Entry files

| File | Runs on | Intent |
| --- | --- | --- |
| daemon `src/entry.native.ts` | Bun | the `vinci` CLI: `start` and `pair` |
| daemon `src/entry-sandbox-bridge.native.ts` | Bun | pi-env's transport to the user's sandbox, bundled next to the daemon entry |
| hub `src/entry.native.ts` | Bun | the hub |
| server `src/entry.server.ts` | any host | `makeServices`, `coreHandler` and portable product services |
| server `src/entry.native.ts` | Bun | personal space paths, MCP discovery, attachment, avatar, network and link factories |
| runtime `src/entry.server.ts` | any host | `makeRuntimeService` and the runtime port types |
| runtime `src/entry.native.ts` | Bun | Pi storage, storage lock, alarm, loaders, MCP clients, provider auth |
| runtime `src/entry-sandbox-bridge.native.ts` | Bun | only the sandbox bridge, so its bundle stays small |
| contracts `src/entry.universal.ts` | any | the oRPC contract, schemas, public types and a few shared helpers |
| client `src/entry.{client,react,web,native}.ts` | apps | RPC client; React hooks; DOM-only and Expo-only hooks |
| ui `package.json` exports | browser, Bun | one export per component; `./native` is the embed page for the daemon |
| web `src/application/server.bun.ts` | Bun | production web server: SSR and the `/rpc` proxy |
| mobile `src/app/_layout.tsx` | iOS | Expo Router root: providers, connection, push |
| desktop `src/desktop.ts` | Electrobun | window, tray, updates, local or remote daemon |

### Naming

Oxlint (`oxlint-plugin-arch` preset in `oxlint.config.ts`) checks file, folder and export names, and its messages say what it expects. Beyond it: values are named for what they hold (singular items, plural collections, `At` for timestamps, units for durations such as `timeoutMs`); booleans and predicates use `is`, `has`, `can` or `should`; Vinci's own Pi tools use the `bot_` prefix, while Pi, MCP and plugin tools keep their providers' names.

## 2. Project structure

### Service pattern (packages/server, packages/runtime, packages/secret-proxy, apps/hub)

Lint enforces one file per write and per read.

```
packages/<package>/src/
├── entry.server.ts                     portable exports, no Bun or file system; secret-proxy has none
├── entry.native.ts                     native factories the daemon injects
├── core/core.services.ts               server only: builds every service once from its deps
├── core/core.handler.ts                server only: the oRPC handler over every rpc file
├── rpc/rpc.<area>.ts                   server only: validates input and calls services
├── rpc/rpc-<part>.utils.ts             helpers shared by rpc files, such as the team refusal
├── types/<domain>[-<part>].types.ts    the domain's schemas, deps and service types
└── services/<domain>/                  one folder per domain; every file starts with the domain name
    ├── <domain>.service.ts             make<Domain>Service(deps) and its inferred type
    ├── <domain>-action.<name>.ts       one write, (deps, params)
    ├── <domain>-query.<name>.ts        one read
    ├── <domain>-<part>.service.ts      a sub-service with its own state
    ├── <domain>[-<part>].extension.ts  a Pi Durable extension
    ├── <domain>[-<part>].task.ts       a Pi task definition
    ├── <domain>.driver.ts              a low-level adapter: HTTP, subprocess, a library's SQLite
    ├── <domain>.native.ts              the domain's native-only implementation
    ├── <domain>.prompts.ts             model-facing text
    ├── <domain>[-<part>].utils.ts      shared helpers of the domain
    └── <domain>[-<part>].constants.ts  one SCREAMING_CASE object of config values and limits
```

```ts
export function makeSkillService(deps: SkillServiceDeps) {
  return {
    actions: {
      configure: (params: SkillConfigureInput) => skillActionConfigure(deps, params),
    },
    queries: {
      settings: () => skillQuerySettings(deps),
    },
  };
}
export type SkillService = ReturnType<typeof makeSkillService>;
```

Factories receive whole services. `packages/server` has about 29 domains, among them `store` (the HTTP client and in-memory copy of the daemon's rows), `settings` (non-secret key/value data such as `skills.directories` or `tools.approvalRules`, the API's `daemon_settings`) and `credentials` (encrypted values, the API's `daemon_credentials`). `packages/runtime` has about 19, among them `storage` (Pi stores and the daemon lock), `alarm` (a host timer per bot at its earliest Pi deadline), `mcp` (connections and tools) and `routine`.

### packages/client

```
packages/client/src/
├── entry.client.ts                     the RPC client and view helpers; no React
├── entry.react.ts                      hooks and TanStack Query options on RPC, Query and React only
├── entry.web.ts  entry.native.ts       hooks that need the DOM, or Expo and React Native
├── client.ts  conversation(s).ts  contexts.ts  notifications.ts    RPC link, reconnect and Pi view state
├── context/<name>.ts                   React contexts the hooks read
├── hooks/use-<name>[.{web,native}].ts  a shared or platform data hook
├── services/<domain>/<domain>.{client,utils,constants,native}.ts    queries, mutations and view helpers of a domain
└── types/<domain>.types.ts             app-side view types
```

### packages/ui

The web components that `apps/web` and the daemon share, exported one per component from `package.json`.

```
packages/ui/src/
├── components/<name>.tsx  components/<area>/<name>.tsx    primitives and shared feature components (chat, bots, artifacts, charts)
├── embed/embed.{client,server}.tsx  embed.native.ts    the artifact embed page; the native part builds and serves it for the daemon
├── services/<domain>/                  helpers of a component
├── lib/<name>.ts                       tiny generic helpers
├── types/<domain>.types.ts             component types
└── styles.css                          shared theme
```

### packages/contracts

```
packages/contracts/src/
├── entry.universal.ts                  the package entry
├── rpc/rpc.router.ts                   the oRPC contract of every procedure
└── types/<domain>.types.ts             Zod schemas and inferred types
```

Not every schema is part of the oRPC contract: `types/data.types.ts` holds the Zod schemas of the API's data model answers (the schema overview, tables, fields, relations, entries and entry pages) and `dataRefusal`, the API's refusal shape that Files reads too. The web app parses `/hub/data/*` answers with them; they keep only the members it reads, and Zod drops the rest.

### Other shared packages

```
packages/
├── env/src/entry.{server,client}.ts    typed process and build env
├── errors/src/                         shared typed errors and their schemas
├── logger/src/                         structured logging and redaction
├── i18n/messages/<locale>/<area>.json  copy per locale (en is the base; pt-PT, de, es, fr)
├── i18n/src/                           Paraglide config and entries; src/paraglide/ is generated
├── avatar-blobs/src/<concern>.ts       the blob avatar engine, player and skins
├── secret-proxy/src/                   the secrets proxy, in the service pattern
├── tanstack-helpers/src/<concern>.ts   head, metadata and favicon helpers
└── typescript-config/{base,react}.json compiler options every package extends
```

### apps/api

The Laravel API. A `daemons` row is the unit: one per user's daemon, plus `template` with no user; its `slug` names that daemon's containers, volumes and owner socket. `daemon_*` rows (UUID keys) cascade with it and are reached under `/internal/daemon/*` with that daemon's token. Tables are snake_case and the daemon speaks camelCase; `DaemonToken` middleware renames keys both ways.

```
apps/api/
├── routes/web.php                      login (/auth/*) and every /internal/* route for the hub and daemons
├── routes/api.php                      files and the data model's tables, fields, relations and entries for the signed-in browser (/api/*)
├── routes/ai.php                       the data MCP server: /mcp (OAuth) and /internal/mcp (daemon)
├── app/Http/Controllers/               login, session, users, admins, hub state, audit, OAuth apps
├── app/Http/Middleware/                InternalToken, DaemonToken, ReadSession, UsersOnly
├── app/DaemonStore/                    one controller per daemon table, on DB::table, plus GlobalSettings
├── app/Accounts/                       users, admins, daemons, sessions and tokens
├── app/*.php                           files: the library, its index and search
├── app/DataModel/                      tables, fields, relations and entries: names, declared tables, the schema reader, the structure lock, controllers
├── app/Mcp/                            the data MCP server: the data model's tools and, when Files is set up, the file tools
├── app/Models/                         Eloquent models: User, Daemon, DaemonSection, AuditEntry, StartSync, LibraryFile
├── app/Jobs/  app/Console/Commands/    the indexing job; vinci:* commands the provisioner and dev scripts run
├── database/migrations/                the schema
└── tests/Feature/                       Pest tests of behaviour through HTTP (`bun run test:api`)
```

The data model's tables are real PostgreSQL tables in `public`, named `_<table key>`, with real columns, keys and foreign keys. `SchemaReader` reads them from the catalog in three queries for every table at once (columns, single-column indexes, single-column foreign keys), and overlays the metadata rows of `data_tables`, `data_fields` and `data_relations`, which hold only presentation and behaviour: a `_` table or column with no row still appears, with `meta: null`. It is built once per request. `Structure` runs every structure change in one transaction under an exclusive PostgreSQL advisory lock, with its DDL and metadata rows together; reads take the shared lock. `Names` is the only place that builds a physical table, constraint or index name. `DeclaredTables` maps API keys to application tables: `users` (`id`, `name`, read-only), whose structure never changes. On the wire every table name is the API key.

Relations are real foreign keys and junction tables, with `data_relations` rows as Directus writes them, keyed by the column that holds the foreign key. The reader gives each field a `Link`: a column with a foreign key (or a relation row) links to one (`m2o`); an alias field that a relation row names in `one_field` is a linked list (`o2m`) or, when that row names the junction's other column in `junction_field`, a many to many (`m2m`) through that junction. Entries code reads which table a field points at, which column holds the foreign key, the junction's two columns, `sort_field` and `one_deselect_action` from it with no further query. `POST /api/relations` makes a whole relation of one kind in one transaction (`RelationsController`, with the shared parts in `Relations`): the foreign key column takes the related primary key's type, and junction foreign keys cascade. A relation goes away with its field or table: a many to many takes its junction table and the alias on the other side, and a table takes every junction that touches it, with the many to many fields on both sides; deleting a table another table's link to one points at is refused. Every foreign key column the API makes has an index, which nested reads use. `users` may be linked to, but never gets a field.

Entries are the rows of those tables, under `/api/entries/{table}` (`EntriesController`), read and written as Directus's items: every request holds the shared structure lock in one transaction, so a write applies whole or not at all. `EntryQuery` turns `fields` into a tree per relation level and `filter`, `search` and `sort` into conditions on the table as `t0` (a filter through a relation is an `EXISTS` on `t1`, and so on), looking every name up in the overview. `EntryReader` runs one query per relation level with `IN (parent keys)` and places the children in memory, at most 100 per parent in a list. `EntryWriter` writes a link to one first, then the row, then the lists (whole, or `{create, update, delete}`; a many to many is a list of junction entries), and fills the uuid, created and updated fields. `Values` checks each value against its field's type before SQL and gives each type one output format; `EntryErrors` turns what PostgreSQL still refuses into a 409 or 422 that names the field. A request body is decoded with its objects kept as objects, so `{}` and `[]` stay apart.

The data MCP server gives bots and MCP clients one tool per data model action (`DataModelTool`). Each calls its route's controller method with a request built from the tool's arguments and the acting user, so it runs the route's validation, lock and transaction; a refusal becomes a tool error with the status, message and field path. `get_schema` and the structure tools answer a compact form of the schema made for a language model. The data model tools do not depend on Files being set up.

### apps/indexer

A private Python service that extracts file text, performs OCR and embeds chunks and queries for the API.

### apps/daemon

```
apps/daemon/src/
├── entry.native.ts                     the vinci CLI and daemon entry
├── entry-sandbox-bridge.native.ts      the sandbox bridge program the daemon runs next to its entry
├── core/core.native.ts                 composition, the public listener, the owner socket, pairing, signals and shutdown
├── core/core-files.native.ts           range replies for /files
└── types/core.types.ts                 daemon composition types
```

Startup (`coreNativeServices`) opens the daemon lock, reads the daemon's rows from the API, builds every service, restores bots and resumes Pi (`makeServices`), then listens. An `AsyncDisposableStack` closes everything in reverse order, also when startup fails.

### apps/hub

```
apps/hub/
├── src/entry.native.ts                 the hub entry
├── src/core/core.native.ts             startup composition, signals and shutdown
├── src/core/core-<part>.native.ts      server and routing, daemon listener, data relay, WebSocket relay, pairing hand-off, admin API, audit, refusal page, password change
├── src/services/<domain>/              accounts, user, daemon, pairing, admin, provisioner, global, audit
├── src/types/<domain>.types.ts         hub schemas, deps and service types
├── tests/<app>[-<part>].test.ts        Vitest end-to-end tests against real throwaway processes
└── tests/support/                      the processes, the real Laravel API and the port block those tests use
```

### apps/web

```
apps/web/
├── vite.config.ts  vite/<name>.vite.ts    Vite config and one plugin group per file
├── public/                             favicons, fonts, images and sw.js, the service worker
└── src/
    ├── application/router.tsx  routes.ts  server.{bun,tanstack}.ts  styles.css    router, route config, servers, global styles
    ├── routes/<area>/<area>.<path>.tsx    one route file per URL, TanStack dot names
    ├── routes/handlers/handler.<name>.ts  a non-page HTTP handler
    ├── components/<area>/<area>-<name>.tsx    feature components of one area (admin, rooms, files, data-model…)
    ├── services/<domain>/<domain>.{client,utils,constants}.ts    web-only queries, helpers and constants
    ├── hooks/  context/  lib/  types/  web-only hooks, contexts, helpers and types
```

Shared primitives live in `packages/ui`. Screens a link can target are routes (`application/routes.ts`); most dialogs are child routes closed with `useDialogNavigation`.

Files and the data model call the API through the hub's `/hub/data/*`, not over RPC, with helpers they share: `services/data-request/data-request.utils.ts` (`dataRequest` sends JSON with the XSRF header, parses the answer with a `@repo/contracts` schema and turns a 404, 409, 413 or 422 into `Errors.DATA_REFUSED` with the API's message, the first error's path and the fields to delete first; plus the retry, missing and problem-text helpers), its types in `types/data.types.ts`, `components/data/data-problem.tsx` and `data-more.tsx`, and the `data_*` copy in `data.json`. Both sections show in the sidebar only when the hub answers the team query (`useTeam().isTeam`).

The Data model section (`/data-model`):

- Routes in `routes/data-model/`: the index opens the first table or an empty state; `create` makes a table; `$tableKey` is the sheet with an `<Outlet />` beside it for its children: `settings`, `delete`, `fields/create`, `fields/$fieldKey/edit` and `delete`, and three siblings for an entry: `entries/$entryKey` (the panel beside the sheet), `entries/$entryKey/full` (the full page) and `entries/$entryKey/delete`.
- `services/data-model/data-model.client.ts`: one `GET schema` query that every screen reads; entry pages per table (`GET entries/{table}` with only the fields shown, 100 at a time by `offset`, with `meta=filter_count`); one entry; the relation picker's search; and the writes. A change of structure refetches every query under `DATA_MODEL.queryKey` (`['data']`), the schema and the entries; an entry write refetches the entry, page and picker queries.
- Its utils: field kinds from `type`, `interface` and `relation`, display names from `translations`, values (`data-model.utils.ts`, `-value.utils.ts`); field bodies (`-field.utils.ts`); one `POST relations` per new relation and the `PATCH`es that edit one (`-relation.utils.ts`); linked values and the nested `create`, `update` and `delete` writes (`-link.utils.ts`); and entry titles from the table's display template, up to two links deep, with the paths each read must add (`-title.utils.ts`).
- Hooks: `use-data-model-entry-edit` (an inline edit changes the cache at once and puts the value back if the API refuses it), `-draft` (the new row, created once its required fields are filled) and `-archive`.
- Components in `components/data-model/`: the sidebar, the sheet (grid, head, toolbar, row, cell, cell editors, choice and relation pickers), the table and field forms (with the relation forms), and the entry panel (header, fields, linked lists with "Create new").

### apps/docs

The public documentation site: a static Fumadocs build (TanStack Start in static mode) of the pages in `docs/`, with no dependency on other workspace packages. It has no login and makes no calls to an app instance. A remark plugin marks the bullet list under a page's `## New behaviors` heading, and the page offers it as a checklist whose ticks and mode stay in the browser's local storage, keyed by page and item text.

```
apps/docs/
├── vite.config.ts  source.config.ts    Vite and Fumadocs Markdown config
└── src/
    ├── application/router.tsx  routes.ts  styles.css
    ├── routes/<area>/<area>.<path>.tsx
    ├── components/<area>/<area>-<name>.tsx
    ├── services/<domain>/<domain>[-<part>].{utils,constants}.ts    content source, languages, Markdown plugins
    └── types/<domain>.types.ts
```

### apps/mobile

```
apps/mobile/
├── app.config.ts  eas.json             Expo config read from env; EAS build and submit profiles
├── babel.config.js  metro.config.js    the Expo toolchain
└── src/
    ├── app/<path>.tsx                  Expo Router screens; _layout.tsx per stack
    ├── application/styles.css          Uniwind theme
    ├── components/<area>/<area>-<name>.tsx    feature screens and components
    ├── components/ui/<name>.tsx        native primitives: GlassSurface, FloatingBar, KeyboardSticky, MessageList…
    ├── services/  hooks/  context/  lib/  types/    mobile-only queries, hooks, contexts, helpers and types
```

The device token lives in `expo-secure-store`.

### apps/desktop

```
apps/desktop/
├── electrobun.config.ts                app identity, build and update address
├── icon.icon/                          the app icon
└── src/
    ├── desktop.ts                      the main process: windows, tray, menus, local or remote daemon
    ├── desktop-<concern>.ts            build, launch, locale, network, notify, objc, server, settings, update, window
    ├── desktop.constants.ts            ports, labels and limits
    ├── types/desktop.types.ts
    └── views/<name>/index.{html,ts}    a bundled webview page
```

### Root

```
./
├── package.json  turbo.json  oxlint.config.ts  .fallowrc.json  vitest.config.ts    workspace, tasks and checks
├── AGENTS.md                           agent instructions; CLAUDE.md links to it
├── DESIGN.md                           UI principles
├── docs/                               human guides and the docs site's pages
├── scripts/<app>.ts  scripts/deploy.ts  scripts/workspace.sh    dev, build, release, deployment and worktree setup
├── deploy/docker/                      the Dockerfile with every image target, and the scripts images run
├── deploy/compose/                     the stack, and the hardened daemon and sandbox services
├── deploy/caddy/  deploy/cloudflare/  deploy/cloud-init/    the edge, the optional tunnel, server setup
├── .agents/references/<name>.md        standing references
├── .agents/skills/<name>/SKILL.md      project skills
└── .agents/sync.ts                     links CLAUDE.md and .claude/: bun run agents:sync
```

## 3. Who holds what

| Location | Holds |
| --- | --- |
| `apps/daemon` | Entry, composition, the Bun listener with the oRPC WebSocket and HTTP adapters, the owner socket, signals, shutdown. |
| `apps/hub` | The login check, routing to the daemon the API names, the three relays, server ID pinning, the pairing hand-off, the admin API and audit, and the global settings and suggested bots it copies (`services/global/`). |
| `apps/api` | Login and sessions, every stored row and its validation, the override copy of global settings, the data model, files and the data MCP server. |
| `apps/web`, `apps/mobile`, `apps/desktop` | UI, connections, device token storage. Web credentials live in a cookie and reach the daemon as Bearer headers. |
| `packages/server` | Product services and RPC handlers: bots, pairing, settings, credentials, permissions, the store, skill, instruction, plugin and MCP settings and discovery. Some handlers apply the team refusal themselves (`rpc-team.utils.ts`). |
| `packages/runtime` | Pi integration: Harness, conversations, tools, hooks, approvals, tasks, watches, recovery, loaders, MCP clients, the command catalog. |
| `packages/contracts` | Public schemas, input and output types, oRPC contracts and errors. |
| `packages/client` | Typed RPC calls, reconnect, Pi view updates, the data hooks web and mobile share. |
| `packages/ui` | Web components shared by `apps/web` and the daemon's embed page. |

## Direction

Decided on 2026-12-01 and not built yet. Do not build against these as if they existed.

- Laravel will own the rules of the tables it stores (bots, settings, devices, pairing), and the daemon will stop keeping its own copy; what Pi Durable keeps stays in TypeScript, unwrapped.
- Every global setting will be served by the API; the hub's copies through owner sockets go.
- The signed-in browser will call Laravel directly for what Laravel owns (data model, files, later the admin panel); the daemon-to-API relay stays.
- `apps/api` will move to Laravel's default layout: Eloquent models, controllers under `Http/Controllers`, form requests, casts.
- Provider API keys will be stored as encrypted rows and applied by each daemon through Pi's own key login; OAuth sign-ins stay in Pi's auth store.
- The desktop app will be only an app of an app instance, with no daemon or bots of its own.
