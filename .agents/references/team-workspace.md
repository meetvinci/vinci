# Team workspace

How a Vinci install works: one daemon per person behind one hub, in Docker.
A person on their own installs the same thing and is its only admin and user.
Human setup guides: [`docs/install/`](../../docs/install/index.md). They are public and translated.
Keep this file and those guides current when the design or a gotcha changes.
The install overview (`index.md`) holds the plain-words summaries.
`admin.md` "Upgrades" keeps the normal upgrade short; each version's one-time steps go under "Notes for older versions", never into the normal steps.
Wire details of the hub, the owner socket and the daemon: [`api.md`](api.md).

## Design

### Shape

- Each person has their own daemon (one owner) and sandbox, each in its own hardened container, with its own volume and network.
- Caddy is the only way in. One hub is the only front door behind it.
- The Laravel API (`apps/api`) is the only login. The hub checks the `vinci_session` cookie with it on every request.
- The daemon never learns about users. Its owner is whoever the hub routes to it.
- Laravel stores, the daemon decides. The API's PostgreSQL holds the people and admins, the hub's state and each daemon's rows (bots, settings, devices, pairing grants, credentials, telemetry). Product policy stays in the daemon.
- The per-person unit is a **daemon**: one `daemons` row per person's daemon, plus `template` with no user. Its `slug` is the person's id and names `daemon-<slug>`, `data-<slug>` and `/ipc/<slug>/rpc.sock`. An admin is an account that holds Ladder's `admin` role (a `user_role` row), asked only through the API's `admin` Gate; an admin may have no daemon. Whether an account belongs to the team is the API's `user` Gate: it has an active personal space, a daemon that is enabled and not removed. Never name a new table, route or class "workspace".
- A person's volume keeps only what is Pi's or the bots': Pi's stores (`data/bots/<botId>/runtime.sql`), `/data/pi` (`auth.json`, `models.json`), each bot's `data/bots/<botId>/mcp.json`, `data/avatars/`, the bot folders (`agents/`, on the sandbox disk) and `~/.agents`.
- A Cloudflare Tunnel is optional: only a transport to Caddy for servers with no public address or open ports.

```mermaid
flowchart TB
  Browser["browser or PWA"] -->|"https://host, or the optional Cloudflare Tunnel"| Caddy
  subgraph Host["Ubuntu x86 server, Docker"]
    Caddy["Caddy<br/>80 and 443, or plain HTTP behind cloudflared"] -->|"/auth/*, MCP and OAuth routes"| Api["apps/api<br/>login, Laravel sessions"]
    Caddy --> Hub["apps/hub<br/>session check, login to daemon"]
    Hub -->|"/internal/*: session, people, hub state"| Api
    DaemonA -->|"47191: /internal/daemon/*, own token"| Hub
    Hub -->|"/rpc, /health, /files, /avatars, /embed, /mcp/callback"| DaemonA["daemon: person A<br/>own container, volume, sandbox"]
    Hub --> DaemonB["daemon: person B"]
    Hub -->|"every other path"| Web["apps/web<br/>one shared web app"]
    Web -->|"SSR with the session cookie"| Hub
    Hub -.->|"owner socket: pairing grant, admin allowlist"| DaemonA
    Hub -.->|"admin changes, token"| Prov["provisioner<br/>Docker socket, runs apply"]
  end
  DaemonA --> Models["model providers<br/>the person's own API key"]
```

### Login

- `deploy/caddy/caddy.compose.yaml` is always in `COMPOSE_FILE`. `apply` refuses a list without it and a leftover `VINCI_AUTH=access`.
- Caddy only checks that a `vinci_session` cookie exists. A visit without it goes to the API's `/auth/required`, which redirects to `/auth/login`. Caddy vouches for nobody: the login page gives every visitor a guest session cookie, so having the cookie proves nothing.
- A page load whose cookie the hub refuses with 401 goes to the login page too. RPC and file requests keep the 401.
- A login is stock Laravel session authentication: `Auth::attempt` on the `web` guard, `SESSION_DRIVER=database` (the `sessions` table, a row per browser, `user_id` set once logged in), the encrypted `vinci_session` cookie, HttpOnly, Secure and SameSite=Lax, `SESSION_LIFETIME=10080` (7 days), set in the image. The hub does not pass the API's `Set-Cookie` back, so the browser's cookie ends 7 days after the login, or after the last response the browser got from the API directly (an OAuth page, a file download); using Vinci does not extend it. The server's row ends 7 days after the last request that saved it, and only the person's own requests to the API save it: the login pages, a file download, the OAuth pages, and the Files library and the data model through `/hub/data/*`. The hub's check (`/internal/session*`) runs `ReadSession`, Laravel's `StartSession` without the save and the cookie (the one deviation from Laravel's session handling, explained in `apps/api/app/Http/Middleware/ReadSession.php`): it reads the row as Laravel does, so a row idle past the lifetime is refused, and never inserts a row for an unknown or unreadable cookie, renews `last_activity` or the payload, or sends `Set-Cookie`. So using the app through the hub does not keep the row alive, a copied cookie ends 7 days after the last such request, and a check cannot write an old payload over the one the OAuth consent page just saved. The password change does not save the session either: it deletes the other logins' rows itself. `POST /auth/logout` (Laravel's CSRF check, which accepts `Sec-Fetch-Site: same-origin` or the `XSRF-TOKEN` cookie as `X-XSRF-TOKEN`) deletes the row; a `GET` there is a 405.
- Ending logins deletes `sessions` rows (`App\Accounts\Sessions::endAll`): a reset, a removal or a disable deletes all of the person's rows, a person's own password change all but the current one. The hub's next check of such a cookie is a 401.
- Only routes that need a login or a form start a session: `/auth/login`, `/auth/logout`, `/oauth/authorize`, `/oauth/apps*` and `/api/*` but the upload ticket. Not `GET /` (the health check), `/auth/required`, `/internal/daemon*`, the other `/internal/*` routes, `/mcp`, `/internal/mcp`, `/oauth/token`, `/oauth/register`, `/.well-known/*` or `/api/files/upload-content`. `/internal/session*` (after `InternalToken`) reads one and never saves it. Laravel prunes rows idle past the lifetime on 2 of 100 session requests, the hub's checks included.
- Wrong passwords: 5 per email and address a minute, 20 per email an hour (`LoginLimits`); `php artisan cache:clear` lifts the locks.
- Open sockets are checked again every 5 s and closed with 1008 when the API refuses the login.
- The admin panel changes people through the API's `/internal/daemons` and `/internal/admins` routes, and resets passwords with `/internal/users/{email}/password`. A reset or removal ends every login of that person, and the hub then revokes every device on the person's daemon through its owner socket (`userRevokeDevices`: `devices.list`, `devices.revoke`; before the removal, after the reset), so their pushes stop. A daemon that does not answer is logged and does not stop the change. A login that only expires keeps its devices: a tap on a push leads to the login page, then the chat.
- The hub resolves each request with `GET /internal/session` (the API's internal token, `Authorization: Bearer`). Answers are cached 5 s per cookie value (at most 1000). The hub never decodes the cookie: it sends it as it came, with the browser's `User-Agent` and `X-Forwarded-For`.
- The hub trusts no identity header, so the web app's SSR calls and open sockets cannot bypass it. It hands the cookie to the web app and strips it before a daemon.
- `POST /hub/password` changes a person's own password (current and new, 12 to 200 characters) and ends their other logins. Rate limits count with the login's.
- Disabling a person in the API (`users.disabled_at`) ends every login, and `/auth/login` refuses them like a wrong password. Enabling turns the login back on. An admin keeps their login while their daemon is disabled.
- Networks: `login` (Caddy and API), `accounts` (hub and API), `api` (API and PostgreSQL), all internal. Caddy alone joins `tunnel`, which has the internet.
- `/internal*` is never public: Caddy answers 404.
- No public response may name its software. Caddy, the API (Apache, PHP, Laravel), the hub and the web app all drop their version headers.
- The API also serves a data MCP server (`/mcp`, OAuth routes) for outside clients. Passport (`AppServiceProvider`): `/mcp` requires the `mcp:use` scope (`CheckToken`), a client is issued only the scopes in its `scopes` column on `oauth_clients` (the MCP package writes `mcp:use` on each client it registers; a migration gave it to the older ones and the CLI's), and a client that asks for none gets `mcp:use`. `/mcp` and the consent (`/oauth/authorize`, shown or approved) serve only accounts the `user` Gate passes (`UsersOnly`, on every request): anyone else gets 403, on `/mcp` with a JSON-RPC error and no `WWW-Authenticate` challenge, since authorizing again cannot help, and on the consent a page that says so instead of Allow. Their tokens are not revoked: they work again once the personal space is on. `vinci:mcp-token` refuses such an account. `/internal/mcp` keeps its own guard, the daemon token. Access tokens last a day, refresh tokens 90 days and each refresh replaces both; `vinci:mcp-token`'s personal access tokens keep a year. A user's own password change, a reset, a removal and turning off sign-in revoke all their tokens, refresh tokens and codes (`App\Accounts\Tokens`); the device-code grant is off, so `/oauth/device*` does not exist.
- The hub's daemon listener (always on, `HUB_DAEMON_PORT`, 47191) is how daemons reach the API. It forwards only `/internal/daemon/*` (each daemon's own rows), `/internal/mcp` (the data MCP server) and `PUT /api/files/upload-content` (a bot's upload, with its ticket), with the daemon's `Authorization` as it came.
  Each daemon has `VINCI_API_URL=http://hub:47191` and `VINCI_API_TOKEN`, its daemon token (`daemon.<uuid>.<version>.<hmac>`, signed with `API_INTERNAL_TOKEN`, not stored). `apply` writes both from `php artisan vinci:daemons`. The API refuses the token once the daemon is disabled, removed or its `token_version` raised. A daemon never talks to PostgreSQL.
  The data MCP server takes its own `daemon-mcp` token, which the daemon reads from `GET /internal/daemon`; only `/internal/mcp` accepts it, and the daemon store refuses it.
  At start a daemon waits up to 25 s for the hub and the API, so `apply` brings the hub up and joins it to every daemon network before any daemon starts (`up --no-start`, the hub and provisioner, `connectHub`, then `up`).

### Hub

- It routes by verified identity only. Cookies, `x-bots-server-id`, `Host` and `x-forwarded-*` never pick the daemon.
- The hub keeps no files. Its state is in the API: the people (`daemons`), admins, pins (`daemons.server_id`), global settings modes (`daemon_sections`), new-person flags (`daemons.is_new`), the start sync (`start_syncs`) and the audit trail (`audit_entries`).
- `/internal/session` answers each login's email, whether it is an admin, and its daemon (slug, name, enabled, advanced). The hub routes by that daemon: `http://daemon-<slug>:47191`, `/ipc/<slug>/rpc.sock`. No enabled daemon means 403.
- The hub pins each daemon's server ID on first contact and checks `/health` against it before forwarding. A mismatch is a 502.
- The people list for the panel is read from `GET /internal/daemons`, cached 1 s. Container states come from the provisioner's `GET /states`.
- `/rpc*`, `/health`, `/files/*`, `/avatars/*`, `/embed/*` and `/mcp/callback` go to the person's daemon. Everything else goes to the web app (`HUB_WEB_URL`).
- `/hub/data/*` is the browser's way to the Files library and the data model (`core-data.native.ts`, an allowlist of methods and paths: `files*`, `schema`, `tables*`, `fields/*`, `relations*` and `entries/*`). The hub forwards it to the API's `/api/*` with the person's `vinci_session` cookie, the browser's own CSRF proof as it came (`Sec-Fetch-Site` and `X-XSRF-TOKEN`; the hub invents none, and Laravel's check stays on) and the browser's user agent and forwarded address (so the `sessions` row, which these requests save, names the browser), for people with an enabled daemon. A change needs a same-origin `Origin` and JSON. Each files route is listed; a table segment must be a table key (`[a-z][a-z0-9_]{0,61}`), a field segment a field key, and an entry key unreserved characters or percent escapes, never `.` or `..`, so nothing else on the API is reachable.
  `PUT files/upload-content` needs the same Origin, `application/octet-stream`, the ticket as a Bearer token and a declared length of at most 50 MB (411, 413). It streams through with the ticket and no cookie. No other request carries the browser's `Authorization`.
  `GET files/<id>/content`, `GET files/<id>/pages/<n>` and `POST files/download` stream through undecoded for up to 30 minutes, with the browser's `Range`, `If-Range` and `If-None-Match`. Back go only the API's `Content-Type`, `Content-Length`, `Content-Encoding`, `Content-Disposition`, `Content-Range`, `Accept-Ranges`, `ETag`, `Cache-Control` and `Content-Security-Policy` (`sandbox` without one). The hub adds `nosniff` and `Cross-Origin-Resource-Policy: same-origin`, because a user's file is served on the app's own origin. Every other answer is `no-store`.
  The data model is the install's, not a person's: as over MCP, every user with an enabled daemon reads and changes every table (the API's `user` Gate), with no permissions yet.
- Env: `HUB_HOST`, `HUB_PORT` (47192), `HUB_WEB_URL`, `HUB_PUBLIC_URL`, `HUB_VERSION`, `PROVISIONER_URL`, `PROVISIONER_TOKEN`, `HUB_DAEMON_PORT` (47191; `0`, any free port, in development); `HUB_DAEMONS` (slug to `{daemonUrl, socketPath}`) only in development and tests.
  `HUB_ACCOUNTS_URL` and `HUB_ACCOUNTS_TOKEN` are required: `caddy.compose.yaml` sets them to `http://api:8080` and `API_INTERNAL_TOKEN`.
- Web: `WEB_HUB_URL` turns on hub mode. Its SSR sends every daemon call to the hub with the cookie, and the web server answers 404 on daemon paths.
  Do not confuse it with the hub's `HUB_WEB_URL`.
- Daemon: `DAEMON_PUBLIC_URLS` makes it advertise only those origins and accept them as browser Origins. `DAEMON_ALLOWED_ORIGINS` adds more.
- First visit: `GET /connect` without a code and without a `bots.connection` cookie makes the hub mint a pairing grant over the owner socket and redirect to `/connect?code=…`.
  The page redeems it once and shows *Opening your workspace*. There is no PIN form for team people.
- The hub mints at most 5 grants per person per 10 minutes.

### Admin panel and owner socket

- `/admin*` is for accounts the API's `admin` Gate allows: those holding the `admin` role. An admin is an account, not necessarily a person. The first admin comes from cloud-init or `vinci:daemon … --admin`; `vinci:admin <email>` makes another by hand. When an admin's daemon is removed, the account stays to administer: its login session stays and its OAuth tokens are revoked. While an admin's daemon is disabled, its login stays and `/mcp` refuses its tokens.
  An admin with no daemon reaches only `/admin*`. `GET /admin/api/me` answers `hasWorkspace` from the same session answer, so the panel hides **Back to app** and offers to add the admin as a user with their email.
- Pages are the `/admin` area of `apps/web`. `/admin/api/*` is the hub's JSON API: admins, people (written to the API, then applied by the provisioner), audit, global settings.
- `/admin/api/users/<id>/rpc/*` relays to that person's owner socket. Same-origin POST only, pinned by server ID.
- The owner socket is a Unix socket in `data/ipc`. The hub mounts the whole `ipc` volume, each daemon only its own folder.
- It serves an explicit allowlist (`RPC_LOCAL_ALLOWLIST`, `packages/server/src/rpc/rpc-local.utils.ts`) that fails closed.
  It covers the settings and bot forms, devices, and the read-only conversation viewer. Anything that acts as the person in a chat is not on it.
- No admin device and no impersonation. The admin reads chats read only, through history reads, with no watch and no read marks.
- The viewer loads nothing from another origin until the admin presses **Load outside content**, which is recorded as a read.
- The audit trail is the API's append-only `audit_entries`: time, admin, kind (read or change), action, person, bot, conversation, status. Never content. Rows keep the slug, not a foreign key, so they outlive a purge.
  A read that cannot be recorded is refused (503). A change that cannot be recorded stands and logs an error. `GET /admin/api/audit` pages it; the panel's **Activity** shows it.
- Relayed procedures whose last segment is `list`, `get`, `catalog`, `settings`, `discover`, `shared`, `local`, `state`, `info`, `status` or `session` write no audit row. Every other relayed call is a change.
- MCP OAuth sign-in is not offered in the panel. The provider's callback lands on the hub, which routes it by the admin's own identity, never the person's daemon.

### Global settings and the template workspace

- `apply` always runs one extra daemon with the reserved id `template`, the `daemons` row with no user. Nobody logs in to it. The admin edits it through the relay as `users/template/rpc/*`.
- There are five settings sections: `models`, `chat`, `tools`, `secrets`, `sources` (`apps/hub/src/services/global/global.constants.ts`).
- Each person's section follows global or is overridden. The hub keeps modes and copy results in the API (`daemon_sections`).
- Chat, Tools, Secrets and the model for new bots are read, not copied: a follower's daemon reads the template's rows from the API (`GET /internal/daemon/global`) and uses them in place of its own. Nothing is pending or failed for them; a stopped or restored daemon reads them at start. Overriding copies them into the user's own rows in the API, in the same transaction as the mode. **Back to global** switches at once and removes nothing.
- Models' provider keys and Sources are still copied from the template to each follower through the owner socket. Following them replaces the user's own values, wholesale; **Back to global** shows by name what the switch would remove, replace or add.
- Global secrets are marked `isGlobal`. A follower uses the template's list and keeps its own secrets; on a name clash the global value wins. The API gives a global secret's value only to a daemon whose Secrets follow global.
- OAuth sign-ins, `models.json`, files outside `~/.agents` and symlinks do not travel.
- Bots on the template are suggested bots. They are copied (profile, instructions, model, mode, the bot's own files) when a person is added or later, and are independent afterwards.
- A new person starts with every section on global. A person whose volume existed before global settings starts overridden.
  `apply` flags the people whose volume it created (`vinci:daemons-new`). The hub polls the flags every 2 s, adopts them as all-global, and clears them.
- A hub start copies Models and Sources only when `HUB_VERSION` differs from the API's start-sync record or a section is left *failed*.
  A restart on the same version, the nightly backup and `purge` copy nothing. A template file edited by hand needs **Sync now**.
- The start sync waits for the template and each daemon to answer `/health`, retries a failed copy up to 5 times and skips a stopped person (*pending*).
- A person can switch Models, Chat or Sources to overridden themselves (`POST /hub/sections/:section/override`, advanced people only, audited). Tools and Secrets are admin-only.

### Containers per person

- Images (`deploy/docker/Dockerfile`): Bun bundles with no `node_modules`, uid 1000 under tini, read-only root. The seven targets are `daemon`, `sandbox`, `web`, `hub`, `provisioner`, `firewall`, `api`.
- A daemon's own rows live in the API. Pi's state and the files bots work on live on the person's `/data` volume: `DATA_DIR`, `HOME=/data/home`, `PI_CODING_AGENT_DIR=/data/pi`.
- Model keys come from `.env` as provider env vars on every daemon. The daemon service lists them one by one. Bots do not see them: the sandbox has none.
- Commands (`bun scripts/deploy.ts`, on the server `bun deploy.ts`): `images`, `cloudflare`, `check`, `apply`, `status`, `backup`, `nightly`, `restore`, `purge`, `disks`, `firewall`, `provisioner`.
- The API is the only list of people. `apply` starts PostgreSQL and the API first (`compose up --wait postgres api`, which migrates), reads the list with `php artisan vinci:daemons`, and renders `users.compose.yaml` from it.
  Per id: `daemon-<id>` (network `user-<id>`, volume `data-<id>`, `VINCI_API_URL` and `VINCI_API_TOKEN`) and `sandbox-<id>` (network and volume of its own).
  A first `apply` writes an empty `users.compose.yaml` first, so Compose can load it. A disabled person's container is removed; their volume and `ipc/<id>` stay.
- By hand: `php artisan vinci:user <email>` makes an account and prints its password once; `php artisan vinci:daemon <id> <email> [--name=…] [--advanced] [--admin]` gives it a daemon. Then `apply`.
- `apply` connects and disconnects the hub to person networks at run time, so open sockets survive adds and removes.
- The sandbox (`sandbox-<id>`, always on):
  - Bots' `read`, `write`, `edit` and `bash` run there, through Pi's Harness `env` and pi-env's `RemoteExecutionEnv`. The daemon image sets `DAEMON_SANDBOX_DIR=/run/sandbox`.
  - With no sandbox connected a tool call fails after 10 s with `SANDBOX_UNAVAILABLE`. Development (`bun run dev`) runs tools in the daemon.
  - The daemon owns the folder it shares with the sandbox and listens on `exec.sock` there. The sandbox mounts it read only and dials in.
  - The sandbox sees the bot folders (`agents/`) and the bots' persistent `HOME` (`bot-home`, mounted at `/home/bot`) from the person's sandbox disk, `home/.agents` read only, and the shared volume.
  - It has no `data/`, Pi dir, model keys or view of the daemon's processes. Limits `SANDBOX_MEMORY/CPUS/PIDS` (512m, 1, 256).
  - Command-type MCP servers run there too, over a spare `exec.sock` connection. Their `env` values are visible to that person's bots.
  - Nothing a bot can write runs in the daemon: no plugins or MCP files from bot folders, no bot instruction file that links outside its folder.
- The sandbox disk: each person's bot-writable data lives on a loop-mounted ext4 image sized by `SANDBOX_DISK` (default 5g), sparse.
  A one-off privileged `disks` service enters the host's mount namespace to create, mount and grow them. A boot unit mounts them before Docker starts containers.
  Growing `SANDBOX_DISK` and running `apply` grows the disks. Shrinking is not automatic. `apply` and `status` warn when the sum exceeds free space.
- Secrets proxy (`packages/secret-proxy`): loopback-only, in process. Bots get placeholders. The proxy swaps them for the real value only toward the hosts a secret allows.
  It resolves once, refuses internal addresses (except `VINCI_INTERNAL_ALLOW`), connects to the checked address, and scrubs responses from allowed hosts as a stream.
  Node needs `NODE_USE_ENV_PROXY`, set for the sandbox. The sandbox reaches it through `proxy.sock`.

### Firewall

- Bots keep the public internet and reach nothing internal.
- Every daemon and sandbox network is a bridge named `mv-d<first 9 hex of sha256(key)>` with `enable_icc=false` and no IPv6. The key is the id, or `sandbox:<id>`.
- The `firewall` service (host network, `NET_ADMIN` only, `iptables-nft`) keeps two named chains for `-i mv-d+`:
  - `VINCI-DAEMONS`, jumped from the first rule of `DOCKER-USER`. Bridged: accept NEW TCP to 47191 (the hub to a daemon, a daemon to the hub's daemon listener), drop other NEW.
    Routed: allow established and `VINCI_INTERNAL_ALLOW`, reject private, CGNAT, link-local, loopback, benchmark, multicast and reserved ranges.
  - `VINCI-DAEMONS-HOST`, jumped from the first rule of `INPUT`: allow established and the allow list, reject the rest (sshd, gateways, any host listener).
- Rules carry a tag of the whole set. The health check (`firewall check`, every 2 s) rewrites missing or changed rules, moves a jump that is not first, and fails when it had to.
  It also fails when `FORWARD` no longer jumps to `DOCKER-USER` or `bridge-nf-call-iptables` is not 1.
- The rules outlive the container. `bun deploy.ts firewall status` shows its state and last problems. `firewall remove` deletes everything (teardown).
- Fail closed at start: `apply` starts the firewall first and stops unless it is healthy. Each daemon and sandbox has `depends_on: firewall: service_healthy`.
  The images always run `firewall-wait.sh` first: a bash `/dev/tcp` connect to the gateway's port 9 until it fails with `Protocol not available`.
  Only our `VINCI-DAEMONS-HOST` rejects port 9 that way, so a host firewall's own reject cannot pass the wait.
- `VINCI_INTERNAL_ALLOW` (`<IPv4>:<port>` TCP, comma separated, empty by default) is the one way to let daemons, sandboxes included, reach an internal destination.

### Provisioner and deploy script

- `bun deploy.ts provisioner` runs in the `vinci-provisioner` image: Bun distroless plus the Docker CLI and Compose. It is the only container with the Docker socket.
  Root with every capability dropped, read-only root, `/opt/vinci` mounted at the same path.
- It answers only `Authorization: Bearer $PROVISIONER_TOKEN` (at least 32 characters) on 47193 of the internal `provisioner` network, which only the hub shares. It has no internet.
- Routes: `GET /health`, `GET /states` (each daemon's container state), `POST /apply {id?}`, `DELETE /admin-password`.
- The hub changes the person in the API first, then calls `POST /apply`. It runs the same `apply` as by hand, one at a time, and waits only for that person's daemon and sandbox.
  A failed `apply` is a 500 `{error}`. The hub then undoes a create (and applies again), rolls back a change that would leave the person enabled, and keeps a disable or removal.
- A panel change and a by-hand `apply` take `apply.lock`. The second fails at once. A lock older than 10 minutes is a crash leftover and is taken over.

### Images and CI

- `.github/workflows/images.yml` and `docker-bake.hcl` build all seven images per architecture on native runners (amd64 and arm64), then `merge` makes one multi-arch tag.
- A `vX.Y.Z` tag (from `scripts/release.ts`) tags `vX.Y.Z`. A push to `main` tags `main` and the full commit. A manual run tags the full commit. There is no `latest`.

### Files

Laravel owns the private Files library. Uploads from the Files page and explicit Vinci Data MCP uploads write originals to the install’s SeaweedFS S3 bucket, then queue file indexing in PostgreSQL. The indexing worker sends bytes to the isolated Python indexer for text extraction, OCR, captions, transcription, page images and Granite embeddings. Page images lie in the bucket beside the originals (`<owner>/pages/<file id>/`). Qdrant holds the vectors. The indexer reads each file in its own process, one at a time, and ends it when the worker's request is gone, so a stopped worker finds the indexer free again. The API authorizes all downloads, lists and searches against the owner. Nightly install backups include both file volumes alongside the database.

### Backups

- A one-person backup (`backup <id>`, and each person in `nightly`) is two files, made with that person's daemon and sandbox stopped: `<id>…tar.gz`, their volume and sandbox disk (Pi's `auth.json` and stores, the bot folders, `~/.agents`), and `<id>….rows.jsonl.gz`, their rows in the API from `php artisan vinci:daemon-export` (bots, preferences, sidebar sections, settings, devices, pairing grants, credentials as ciphertext, telemetry).
  `restore <id>` imports the rows first (`vinci:daemon-import`, one transaction: the same slug only, and credentials that decrypt with this `API_APP_KEY`, else nothing changes), then fills the volume and disk. It sets the pin to the restored server ID and restarts the hub when that changed. It leaves the `daemons` row, the account, the section modes and the file library alone. An archive without a rows file restores the volume and disk only.
- `nightly` is a host systemd timer (`nightly install`, `BACKUP_TIME`, default 03:00, 2 hour limit).
  It backs up every person one at a time, PostgreSQL (`pg_dump`, nobody stopped: the people, logins, hub state and every daemon's rows, credentials encrypted with `API_APP_KEY`), the file library, and the deployment files, into `backups/<UTC time>/` with a `manifest.json` (tag, people, sizes, SHA-256).
- Retention keeps every run of the `BACKUP_KEEP_DAILY` (7) newest days that have one, and the newest run of each of the `BACKUP_KEEP_WEEKLY` (4) newest weeks.
- Off-site: with `BACKUP_S3_BUCKET` set, each kept run is encrypted with GnuPG (AES-256, `BACKUP_PASSPHRASE`, at least 20 characters) and uploaded with Bun's S3 client. Nothing goes up without a passphrase.
  GnuPG runs from the `vinci-daemon` image of `VINCI_TAG`. `nightly fetch <time>` brings one back. The bucket keeps the same retention.
- A whole restore (`restore <folder>`) needs the run's `postgres.sql.gz` and a server with no people's volumes. It refills every volume, restores the database, then runs `apply`.
- Upgrade is `VINCI_TAG` in `.env` plus `docker compose up -d --wait`, then `apply`.

### Cloud-init and test servers

- `deploy/cloud-init/user-data.yaml` turns a fresh Ubuntu x86 server into an install. Its five values are `{{host}}`, `{{admin}}`, `{{ref}}`, `{{tag}}`, `{{registry}}`. It holds no secret.
- Log: `/var/log/vinci-install.log`. Result: `/var/log/vinci-install.result` (`ok` or `failed: <step>`).
- `bun scripts/test-server.ts rebuild|check|status|password|render <server>` works on the disposable Hetzner servers listed in `TEST_SERVERS` in the untracked `.env`.
  `--ref local` sends this checkout's HEAD over SSH instead of fetching a ref from GitHub. `--host` defaults to `<ip with dashes>.sslip.io`. Let's Encrypt allows 5 identical certificates a week per name, so rotate servers.

### User app in a team install

- Every daemon is a team daemon. Its public door refuses, for every device, changes to: a bot's mode, approval rules and timeout, `policyDefaults`, the secrets mode, an MCP server with a `command` or `env`, `mcp.replace` and `limits.configure`.
  The answer is `TEAM_MANAGED` (403). Only a change is refused: an unchanged value passes. The owner socket keeps all of them.
- The app hides complexity; it is not a permission system. The **Advanced user** switch (per person, set by an admin, kept on their `daemons` row) also shows Models, workspace chat settings and Sources.
- Bot modes: `read-only`, `normal`, `no-questions`. New bots start at `normal`, which follows the person's approval policy (`tools.policy`, with the admin's defaults in `tools.policyDefaults`).
  Only the person trusts an MCP server. Approval details: [`api.md`](api.md).
- Every bot starts once, the first time its person opens its chat (`bots.open`). No model runs before a person arrives.

### Development

- `bun run dev:web` (`scripts/hub.ts dev`) needs Docker. It starts PostgreSQL and the real Laravel API (`scripts/api.ts`), the daemon with the API's token for `dev`, a hub and Vite in hub mode behind a stand-in for Caddy on the first port, and prints a login link. The stand-in sends the API the paths Caddy does (`@apiPages`) with the public host and scheme, so an MCP client connects to `<public address>/mcp` and signs in there.
  The accounts are real API accounts: `dev@example.com` (an admin with the daemon `dev`) and `admin@example.com` (an admin with no daemon). Their passwords stay in `<data>/api/dev-passwords.json`. Open the stack at its public address: the hub checks the Origin of admin changes against `HUB_PUBLIC_URL`.
  `--files` also starts what the Files library needs: the object store, Qdrant, the indexer (`vinci-indexer:dev`, built on first use, with `apps/indexer` mounted) and the queue worker, in containers named like the API's with their data in `<data>/api/objects` and `<data>/api/qdrant`. They publish no port: only the API's network reaches them.
  `--built` serves the built web app instead of Vite, with no hot reload. It is for checking what installs serve; an admin without a workspace (the printed `&as=admin` link) sees the panel only in this mode.
- Each checkout has its own stack. Its state is in `.local/` at its root (git-ignored): the daemon's `DATA_DIR`, the API's storage, secrets and PostgreSQL in `.local/api/`. Its eight ports start at `VINCI_DEV_PORT` from its `.env`, 47190 when unset, as in the main checkout, which the iOS and desktop apps in development point at. `--port` and `--data` win.
  `scripts/workspace.sh setup` (Orca's `setup`) gives each other worktree the first free block of eight from 47500, in steps of ten, past the desktop app's own ranges. It records the claim in `~/.local/state/worktree-ports/ports/<port>` (the checkout's path, a registry other projects on the machine share); a claim whose checkout is gone is free again. It writes `.agents/state.md` and starts nothing.
  `scripts/workspace.sh archive` (Orca's `archive`) sends SIGTERM to that worktree's `scripts/hub.ts dev`, removes every container, network and volume labelled `vinci.dev.checkout=<checkout path>` (`scripts/api.ts` and the sandbox set it) and releases the ports. It refuses the main checkout and is safe to run twice.
  `bun run dev:web` runs `scripts/hub.ts` directly, not through turbo: turbo's launcher drops a SIGINT sent from outside, so only a Ctrl-C in its terminal stopped it. One SIGINT, SIGTERM or SIGHUP to the process stops everything it started, its containers included, during startup too.
  Data in `~/.config/vinci-dev`, the old shared folder, is no longer read and can be deleted.
- Hub tests (`bun run test` in `apps/hub`) start the real API once (`hub-ports.setup.ts`) for the test daemons' rows. The hub's own calls go to an API fake (`tests/support/hub-api.fixture.ts`).
- Hub tests run under Node, so Bun's `fetch(url, { unix })` silently ignores `unix`. Use `node:http` `request({ socketPath })`.

## Decisions

Only decisions in force. Each has one reason.

| Decision | Why |
| --- | --- |
| One single-owner daemon per person, one container and volume each, no users table in the daemon | The container is the only isolation between people |
| The Laravel API's session login is the only login. The Cloudflare Tunnel is an optional transport | One login the install owns, revocable, with self-service password change and no Cloudflare account needed |
| The hub checks the session itself. No identity header from Caddy | The web app's SSR calls and open sockets would bypass a Caddy header |
| No admin device and no impersonation: admins act through the owner-socket allowlist | A device paired into a person's daemon would steal their pushes and blur accountability |
| Admins are fully trusted. They configure bots, MCP included, and may read every chat read only | Configuring bots is what the panel is for; every read is audited without content |
| New ids come from the name and are unique against every `daemons` row, removed ones included, until `purge` | A removed person's volume is kept; reusing an id would hand the new person old data |
| Each person uses their own model API keys. No shared subscription logins, no model gateway | Provider terms forbid routing other people through one subscription |
| Global settings live in a hidden template workspace, per section, follow or override | The admin learns one set of forms; the template is an ordinary daemon |
| Followers read the template's rows where they are rows; only provider keys and `~/.agents` are copied | A second copy goes stale and fails; files and Pi's auth store are not rows |
| Laravel stores and the daemon decides; daemons reach the API only over HTTP through the hub | One source of truth the install owns; a daemon reaches only its own rows, never PostgreSQL |
| Suggested bots are copied, not shared. Conversations, routines and todos never travel | The person owns their copy |
| A hub start copies Models and Sources once per version | An upgrade is the sync step; a purge restarts the hub without copying |
| The team app hides settings instead of blocking them; only the security-relevant ones are also refused by the daemon | Most people were overwhelmed; the daemon decides, so the hub parses no bodies |
| Bot tools run in one sandbox container per person, always on in Docker; bots of one person share it | The owner socket, the daemon token, Pi's auth store and model keys leave a bot's reach. Per-bot containers would need the Docker socket next to the daemon |
| The daemon owns the shared folder and listens; the sandbox dials in | A bot can neither replace `exec.sock` nor make the daemon connect to a path it chose |
| Nothing a bot can write runs in the daemon | A plugin a bot wrote would read every key |
| Command MCP servers run in the sandbox; their `env` is visible to that person's bots | Third-party code driven by a bot's input must not sit next to the daemon token and credentials |
| The secrets proxy is its own loopback-only server and forwards in process | It can check the address it connects to and scrub as a stream with no size limit |

## Risks and gotchas

Most important first. Each is current behavior.

1. **A bot that runs commands controls every bot folder of its person.**
   Its tools run in the sandbox, which reaches no daemon files, owner socket, model keys or internal address.
   It can still read, change and delete every file in all of its person's bot folders, and `bot-home`.
   Bots of one person share the sandbox and see each other's folders.
   What the sandbox shares with the daemon is the daemon's attack surface: the daemon treats every sandbox reply as untrusted (a bot can pose as pi-env), and reads bot folders only through `runtimeBotFiles`.
   Keep the owner-socket allowlist to what the forms need. A bot cannot reach it, but it is the admin's full door.
2. **A login is only as safe as the API and its database.** The hub believes whatever `/internal/session` answers. Whoever controls the API, its database or `API_INTERNAL_TOKEN` can log in as anyone, admins included.
3. **The provisioner holds the Docker socket, which is root on the host.** Whoever holds `PROVISIONER_TOKEN` and reaches port 47193 controls the server.
   Only the hub shares its network. Keep it that way. Nothing else may join a person's `user-<id>` network: removing that person fails while another container is attached.
4. **Rolling back is not free.** Every one of these has one fix: run the old release's `apply`, or restore.
   - The API migrates PostgreSQL when it starts and does not migrate down. An older image on a newer database is unsupported: roll back by restoring a whole nightly run of that version.
   - A version that keeps people in the API cannot go back to one that kept them in files without that older version's backups.
   - Rolling back past the sandbox wakes whatever bots left in their folders.
   - Moving daemon networks to the firewall's bridge options (first `apply` with the firewall) needs the hub and every daemon removed first, or the hub gets `ENOTFOUND` and answers 502.
5. **`docker compose up -d --wait` alone does not finish an upgrade.** The template and per-person services exist only in `users.compose.yaml`, which only `apply` writes. Run `apply` after it.
   The first upgrade from before the sandbox existed has bot tools off between `up -d --wait` and `apply`.
   Open tabs see one 502 on `/health` while a daemon is recreated and reconnect by themselves.
6. **Load images before changing `VINCI_TAG`.** Compose tries to pull a missing tag (`pull access denied`). There is no `latest` image: set a release tag.
7. **The firewall is the isolation from the host and the cloud.** Docker's per-bridge rule isolates people from each other; the firewall stops everything internal.
   - Keep the firewall healthy: `apply` refuses to start daemons otherwise.
   - A flush of the ruleset while everything runs leaves bots unfiltered until the next check (at most about 2 s). If it removed Docker's chains too, forwarded traffic is also unfiltered until Docker writes them.
   - Docker ignores `depends_on` when it starts containers itself (reboot, its own restart). The wait in the images is what holds then.
   - Loading `br_netfilter` sends bridged frames of every Linux bridge through `FORWARD`. A host with other bridges (LXD, libvirt) needs its own rules.
   - Never put secrets in a server's cloud-init user-data. The cloud provider's metadata service is rejected for bots, but not for the host.
   - `VINCI_INTERNAL_ALLOW` opens the destination to sandboxes too.
   - Bun reports every failed TCP connect as `ECONNREFUSED`; use bash `/dev/tcp` to tell a reject from a closed port.
   - Docker networks reach host services on `0.0.0.0` unless the firewall rejects them. Only the hub reaching a daemon holds between containers, not for host ports.
8. **Pins and routing.**
   - A pin mismatch is a 502 with an admin-facing log line, never a forward. Change a pin (`daemons.server_id`) only after confirming which daemon belongs to whom.
   - `purge` deletes the person's `daemons` row (`vinci:purge-daemon`), which takes their pin, modes and `daemon_*` rows with it, then restarts the hub, which keeps pins and modes in memory. Otherwise a re-added id gets 502 forever.
   - A removed person's row stays (no user, `removed_at` set) and keeps their id taken until `purge`.
   - Without `WEB_HUB_URL` the web server falls back to its cookie-address proxy. `WEB_HUB_URL` and `HUB_WEB_URL` are easy to swap.
   - A public origin gets 403 from every daemon unless it is in `DAEMON_PUBLIC_URLS` or `DAEMON_ALLOWED_ORIGINS`. Origins must be bare. `daemon.yaml` hard-codes `https://`, so a plain-HTTP local stack needs a copy.
9. **Pairing limits are per person.** A daemon counts its person's devices and the hub's calls together. Every wrong PIN counts against all live grants of that daemon, and 5 wrong PINs cancel them all.
   The hub mints at most 5 grants per person per 10 minutes, which also ends any redirect loop.
   The first redeem on a daemon with no device deletes all grants issued by the CLI (`vinci pair`), so do not run it on a team daemon at the same time as a first visit.
   Any paired device can revoke every other device of that person.
10. **Backups and restores.**
    - A whole restore puts every volume and the database back before `apply` starts anyone. A restored pin refuses a fresh daemon; a person without one pins the fresh ID.
    - A one-person restore puts back the person's rows and pin from its rows file, and restarts the hub when the pin changed. Their modes, `daemons` row and account stay today's. Models and Sources hold backup-time values until **Sync now**; the read sections use today's global values. A device paired after the backup gets 401 and re-pairs.
    - `backup` and `restore` start containers with `--no-recreate`, so a backup during an upgrade does not move a person onto new deployment files.
11. **`.env` values cannot carry `$`.** Bun and Compose both expand it. Compose warns on every call. The same file holds every secret: never give a container the whole `.env`.
12. **Global settings overwrite.**
    - Switching Models or Sources to global replaces the person's values, and for `sources` their whole `~/.agents` folder. The preview names what would change but never returns a value.
    - The read sections never overwrite on following; overriding overwrites the user's own values with the global ones of that moment.
    - `models.json` does not travel. A new person's first turn goes to the real provider unless their `/data/pi/models.json` says otherwise (a test server's mock model needs it written there).
    - A person with no mode record whose volume already existed is overridden on every section until an admin switches one.
    - Modes the hub cannot read from the API refuse section writes instead of guessing.
13. **The sandbox's limits.**
    - A hostile MCP server can fill its sandbox's process limit. `npx` and `uvx` servers download on first start, and start for every bot when the daemon starts.
    - A full sandbox disk refuses a new bot cleanly and never blocks a start. A person whose disk is not mounted cannot start, and Docker does not retry.
    - `docker kill` of a sandbox counts as a manual stop with `restart: unless-stopped`.
14. **What the secrets proxy does not stop.** A destination that transforms the value in another way (a hash, another encoding, a split) still hands it over, so a secret's hosts must be ones the admin trusts with it.
15. **Hub restart and sync behavior.** A hub start waits for every daemon, so an upgrade that restarts everyone together does not fail the first copies. A person still down after 2 minutes shows *failed* until the next start or **Sync now**.
16. **Admin panel rules for code.**
    - Reads allowed on the owner socket must be free of side effects. Check each new one before allowing it.
    - The panel's transcript and every panel screen must use `useRpc()` (the person's relay), never the app's global RPC client.
17. **Container basics.** Bun as PID 1 ignores SIGTERM, so the images run tini. `HOME` must live on the volume. Pi needs a writable Pi dir even to read credentials.
    A paused container blocks every panel change.
18. **HTML pages and the web document.** In the person's app a page with script, an event handler, `javascript:`, `http-equiv`, `link`, a frame or a `template` is held until **Run page**. The web document sets `frame-src 'none'`.
    No content security policy stops WebRTC in Chrome, and Chrome connects for links and frames before CSP or sandbox refuse them, so only a frame without script contains a page.
19. **`daemon.yaml` still sets `DAEMON_TEAM: 'true'`.** Daemons ignore it. It stays so an image from before every daemon refused those changes still refuses under newer files during an upgrade or a rollback. Remove it after the next release.
20. **Electrobun stays on 2.0.5.** 2.0.6 changes the prepared-update format and the desktop app's own signature check would stop working (`docs/desktop-release.md`).
