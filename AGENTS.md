# Vinci

A bot backend. Vinci installs one way: Docker, with a hub (`apps/hub`) that takes identity from the Laravel API's session login (it checks the `vinci_session` cookie with `apps/api`), an admin panel, and per person one daemon and one sandbox. A person on their own installs the same thing and is its only admin and user. Each daemon serves one owner and runs each bot as a persistent Pi Durable agent. The API stores and the daemon decides: the API's PostgreSQL holds the people, the hub's state and each daemon's rows, which the daemon reaches over HTTP through the hub, and the API also applies the global settings' data rules (architecture reference, section 1); only Pi's stores and the bots' files stay on a person's volume. The web (`apps/web`), iOS (`apps/mobile`) and macOS and Linux (`apps/desktop`) apps are clients of the install and talk over oRPC through the hub. The native daemon runs only for development.

## Read first

- Before code changes, read `.agents/references/architecture.md` for structure and module conventions.
- For daemon, RPC, storage and Pi behavior, read `.agents/references/api.md`.
- Before UI changes, read `DESIGN.md`.
- For the product's vocabulary, read `.agents/references/glossary.md`; use its terms in new text.
- For the install (hub, containers, deployment), read `.agents/references/team-workspace.md`; keep it and `docs/install/` current when that work changes.
- To install, operate or tear down a team installation on a server, use the `vinci-deploy` skill.
- For Pi Durable work, read `packages/runtime/node_modules/@earendil-works/pi-durable/README.md` first.

## Rules

- Follow nearby code. Keep changes direct; add no compatibility shims or speculative abstractions.
- Prefer library features to custom infrastructure. For Pi Durable, check its tools, extensions, hooks, documents, tasks, watches and recovery before adding app tables, queues, registries or wait mechanisms. Name the concrete API gap before writing a replacement; Vinci keeps only product policy and host integration.
- Store application secrets as encrypted entries through the credentials service (the API's `daemon_credentials`). Pi provider authentication stays in Pi's own auth store.
- Each daemon has one owner: the person the hub routes to it. No users, organizations, roles or password login inside a daemon. Devices get a token only through a pairing grant the hub issues after login. The hub and the admin panel use the owner-only daemon socket. Public transport cannot issue local grants. CLI commands reuse running services; only startup opens stores.
- Build no product feature for a native install. The native daemon exists for `bun run dev`; keep it working, nothing more.
- `apps/daemon` is startup, composition, transport and shutdown only. Product logic belongs in server, Pi integration in runtime, and native implementations in their owning package. Follow the ownership table in the architecture reference; fix conflicting code rather than the rules.
- Services own one concrete domain and receive whole service dependencies. A combined response does not justify a catchall service.
- User-facing copy uses English keys in `packages/i18n/messages/en/`. Add each new or changed key to every other locale folder (`pt-PT`, `de`, `es`, `fr`) with a translation in the same change.
- Architecture, lint, TypeScript and Fallow rules change only on the user's explicit request; fix the code to pass a check.
- Keep development data and credentials separate from production. The user owns the dev servers: ask before stopping or starting one. If a dev terminal has crashed, restart it in the same terminal and say so.
- `bun run dev:web` needs Docker: it starts PostgreSQL and the Laravel API (`scripts/api.ts`), the daemon, the hub and the web app and prints a login link; open it once and you are signed in as the dev user. Pass `--url <origin>` for another origin, and `--sandbox` to run bot tools in the Linux sandbox.
  `--built` serves the built web app as an install does, with no hot reload: use it to check, not to code. It shows what only the build has (service worker and push, caching, bundling) and is the only way to see an admin without a workspace, through the second login link it prints.
  Each checkout runs its own stack, with its state in its own `.local/` and its ports from `VINCI_DEV_PORT` in its `.env`: the main checkout keeps 47190 to 47197; `./scripts/workspace.sh setup` (Orca's setup) gives each worktree its own block and starts nothing, and `./scripts/workspace.sh archive` stops that worktree's stack and removes its containers. `.agents/state.md` lists the checkout's ports.
- A new native dependency on mobile needs a rebuild of the iOS dev app before its JavaScript can load; say so when you add one.
- Pending work goes in `.agents/docs/todos.md`, which git ignores. In a worktree that file is temporary: it goes when the worktree is removed. Write what must last in the main checkout's copy (the first path `git worktree list` prints).
- Add tests only when the user asks.
- After a substantial set of code changes, run the `vinci-review` skill in full (simplify, code, blast), fix its findings within the task, and rerun the affected checks before reporting completion.

## Validation

Run `bun run check` and `bun run lint`; use `.agents/references/quality-gate.md` when reviewing. After changing agent guidance, run `bun run agents:sync`.
