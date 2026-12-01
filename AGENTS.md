# Vinci

A bot backend. Vinci installs one way: Docker, with a hub (`apps/hub`) that takes identity from the Laravel API's session login (it checks the `vinci_session` cookie with `apps/api`), an admin panel, and per user one daemon and one sandbox. One user on their own installs the same thing and is its only admin and user. Each daemon serves one owner and runs each bot as a persistent Pi Durable agent. The API's PostgreSQL holds the users, the hub's state and each daemon's rows, which the daemon reaches over HTTP through the hub; only Pi's stores and the bots' files stay on a user's volume. The web (`apps/web`), iOS (`apps/mobile`) and macOS and Linux (`apps/desktop`) apps talk to the app instance over oRPC through the hub. The native daemon runs only for development and inside the desktop app.

## Read first

- Before code changes, read `.agents/references/architecture.md`: a description of how the code is laid out today, with its Direction section of decisions not built yet.
- For daemon, RPC, storage and Pi behavior, read `.agents/references/api.md`.
- Before UI changes, read `DESIGN.md`.
- For the product's vocabulary, read `.agents/references/glossary.md`; use its terms in new text.
- For the install (hub, containers, deployment), read `.agents/references/team-workspace.md`; keep it and `docs/install/` current when that work changes.
- To install, operate or tear down a team installation on a server, use the `vinci-deploy` skill.
- For Pi Durable work, read `packages/runtime/node_modules/@earendil-works/pi-durable/README.md` first.

## Rules

- Follow nearby code. Keep changes direct; add no compatibility shims or speculative abstractions.
- Prefer library features to custom infrastructure. For Pi Durable, check its tools, extensions, hooks, documents, tasks, watches and recovery before adding app tables, queues, registries or wait mechanisms. Name the concrete API gap before writing a replacement; Vinci keeps only product policy and host integration.
- Store application secrets as encrypted entries through the credentials service (the API's `daemon_credentials`). Only the daemon-token route that reads one value returns it: no RPC reads a secret, and no listing, catalog, log or error carries a value. Pi provider authentication (API keys and OAuth sign-ins) stays in Pi's own auth store.
- Each daemon has one owner: the user the hub routes to it. No users, organizations, roles or password login inside a daemon. Devices get a token only through a pairing grant the hub issues after login; tokens and PINs are stored as hashes, and a grant is consumed in the same transaction that creates the device. The hub and the admin panel use the owner-only daemon socket. Public transport cannot issue local grants. CLI commands reuse running services; only startup opens stores.
- The hub routes by the identity the API's session answer gives, never by a client-chosen address or header, and fails closed when the API cannot answer. The hub keeps no files: its state is API rows.
- A daemon reaches only its own rows: over HTTP with its own daemon token, never PostgreSQL, and the API scopes every `/internal/daemon/*` query to that token's daemon. Laravel migrations change the schema.
- Pi owns conversation state: transcripts, execution, approvals, tasks and waits. No message mirror, approval table, job table, second queue or waiter registry outside Pi.
- Pi stores names: never rename a shipped Pi extension, a Vinci tool (`bot_` prefix) or another persisted Pi identifier. The permission extension stays the last one installed, so every tool goes through approval; only trusted registrations skip it, and a failed judge asks. Commands are never retried on their own; a resubmission reuses its Pi request ID.
- Dependencies point one way: packages never import apps; `packages/runtime` (the only package that talks to Pi) never imports server or client; apps never import server or runtime code or server env.
- The daemon checks `Origin` on WebSocket upgrades and HTTP RPC and authenticates every call except pairing redemption and the MCP OAuth callback page. Web keeps its device token in a cookie, mobile in `expo-secure-store`, never in page JavaScript storage. The service worker caches nothing.
- `apps/docs` is a static site: no login, no calls to an app instance.
- Build no product feature for a native install. The native daemon exists for `bun run dev`; keep it working, nothing more.
- `apps/daemon` is startup, composition, transport and shutdown only. Product logic belongs in server, Pi integration in runtime, and native implementations in their owning package behind `/native`, so server and runtime can still run on another host.
- The architecture reference describes how the code is laid out today; it is not a rule. When it and the code disagree, say so and ask which one changes. In `apps/api`, do it the way Laravel does by default unless a rule here says otherwise.
- Services own one concrete domain and receive whole service dependencies. A combined response does not justify a catchall service.
- User-facing copy uses English keys in `packages/i18n/messages/en/`. Add each new or changed key to every other locale folder (`pt-PT`, `de`, `es`, `fr`) with a translation in the same change.
- Lint, TypeScript and Fallow settings change only on the user's explicit request; fix the code to pass a check. Lint keeps one file per write and per read in the service pattern. The rules that are not negotiable are the ones in this file: one owner per daemon, a daemon reaches only its own rows, secrets only through the credentials service, Pi owns conversation state.
- Keep development data and credentials separate from production. The user owns the dev servers: ask before stopping or starting one. If a dev terminal has crashed, restart it in the same terminal and say so.
- `bun run dev:web` needs Docker: it starts PostgreSQL and the Laravel API (`scripts/api.ts`), the daemon, the hub and the web app and prints a login link; open it once and you are signed in as the dev user. Pass `--url <origin>` for another origin, and `--sandbox` to run bot tools in the Linux sandbox.
  `--built` serves the built web app as an install does, with no hot reload: use it to check, not to code. It shows what only the build has (service worker and push, caching, bundling) and is the only way to see an admin without a workspace, through the second login link it prints.
  Each checkout runs its own stack, with its state in its own `.local/` and its ports from `VINCI_DEV_PORT` in its `.env`: the main checkout keeps 47190 to 47197; `./scripts/workspace.sh setup` (Orca's setup) gives each worktree its own block and starts nothing, and `./scripts/workspace.sh archive` stops that worktree's stack and removes its containers. `.agents/state.md` lists the checkout's ports.
- A new native dependency on mobile needs a rebuild of the iOS dev app before its JavaScript can load; say so when you add one.
- Pending work goes in `.agents/docs/todos.md`, which git ignores. In a worktree that file is temporary: it goes when the worktree is removed. Write what must last in the main checkout's copy (the first path `git worktree list` prints).
- Before writing tests, ask the user which kind the change needs. Aim for high-level behaviour (a feature through its HTTP route or public operation), not small unit tests of internals, which add little and break on every change. `apps/api` has a Pest suite (`bun run test:api`, Pint with `bun run lint:api`); the hub has Vitest end-to-end tests.
- After a substantial set of code changes, run the `vinci-review` skill in full (simplify, code, blast), fix its findings within the task, and rerun the affected checks before reporting completion.

## Validation

Run `bun run check` and `bun run lint`; use `.agents/references/quality-gate.md` when reviewing. After changing agent guidance, run `bun run agents:sync`.
