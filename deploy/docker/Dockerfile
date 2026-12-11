# syntax=docker/dockerfile:1
# Vinci container images: a shared Bun build and runtime targets for the team stack.
# Build from the repo root: bun run build:images (see scripts/deploy.ts).
# Unprivileged Bun services run as uid 1000 under tini and work with a read-only root, a /tmp tmpfs, cap_drop ALL and no-new-privileges.
# Bundles run with --no-install: an unresolved optional import must fail, not download a package from npm at runtime.
ARG BUN_IMAGE=oven/bun:1.4.4
# The Docker CLI and its Compose plugin for the provisioner: static binaries, nothing else from this image.
ARG DOCKER_CLI_IMAGE=docker:29.8.2-cli
# Node with npm and npx, and uv, for the sandbox: the binaries only. Node is the same Debian release as the Bun image.
ARG NODE_IMAGE=node:24.22.0-trixie-slim
ARG UV_IMAGE=ghcr.io/astral-sh/uv:0.13.0

FROM ${BUN_IMAGE}-slim AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile
# The product name the web app is built with (it reads VITE_APP_NAME, else this); an install's own APP_NAME in .env
# names the daemon, hub and API at run time. docker-bake.hcl and `bun run build:images` pass it.
ARG APP_NAME=Vinci
# The server bundle the desktop app ships: built web app, Bun bundles of the web server and daemon,
# the Takumi binding, Photon's WebAssembly and its worker, and the prebuilt artifact embed. No other
# node_modules reach the runtime images.
RUN bun scripts/desktop.ts bundle

FROM build AS hub-build
# The Vinci version the admin panel shows: the release (0.2.0), or the release and the short commit for any other build
# (0.2.0 (48c774c)). images.yml and `bun run build:images` pass it; a build without it fails here, not on an install.
ARG VINCI_VERSION
RUN test -n "$VINCI_VERSION" || { echo 'Pass --build-arg VINCI_VERSION (bun run build:images does).' >&2; exit 1; }
RUN bun build apps/hub/src/entry.native.ts --target=bun --outdir=/out/hub

# pi-env, the small remote-execution program Pi ships prebuilt for every platform: the sandbox needs only this
# machine's. Checked against the SHA-256 of @earendil-works/pi-env 1.4.0's binaries; a new version needs new sums.
FROM build AS pi-env
ARG TARGETARCH
RUN arch=$(echo "$TARGETARCH" | sed s/amd64/x64/) \
 && case "$arch" in \
      x64) sum=46dde0e25b5cf1a327a10ddcb25f746f85b783492f5b225dfaa1a0d84cf5b56a ;; \
      arm64) sum=2a98a5576aed5f24b1b218e3025dcf6a2ea005ecbd8115aef63e443e6e8bffb8 ;; \
      *) sum=unknown ;; \
    esac \
 && cp "packages/runtime/node_modules/@earendil-works/pi-env/bin/pi-env-linux-$arch/pi-env" /pi-env \
 && echo "$sum  /pi-env" | sha256sum -c -

# tini for every image.
FROM ${BUN_IMAGE}-slim AS tini
RUN apt-get update && apt-get install -y --no-install-recommends tini && rm -rf /var/lib/apt/lists/*

# The hub: checks each login with the Laravel API, which also says which daemon is the user's, and routes each user to
# it. It keeps nothing on disk: its state is in the API. It reaches daemon owner sockets, so it runs as the same uid as
# the daemons.
# HUB_PUBLIC_URL, HUB_WEB_URL, HUB_ACCOUNTS_URL and HUB_ACCOUNTS_TOKEN come at run time.
FROM ${BUN_IMAGE}-distroless AS hub
COPY --from=tini /usr/bin/tini-static /usr/bin/tini
COPY --from=hub-build /out/hub /app/hub
USER 1000:1000
# Only the admin API answers with VINCI_VERSION, and `bun deploy.ts status` prints it.
ARG VINCI_VERSION
ENV HUB_HOST=0.0.0.0 HUB_PORT=47192 VINCI_VERSION="${VINCI_VERSION}"
EXPOSE 47192
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["bun", "-e", "process.exit((await fetch(`http://127.0.0.1:${process.env.HUB_PORT}/hub/health`)).ok ? 0 : 1)"]
ENTRYPOINT ["tini", "--", "bun", "--no-install", "/app/hub/entry.native.js"]

# The web app: SSR and static assets. It stores nothing.
FROM ${BUN_IMAGE}-distroless AS web
COPY --from=tini /usr/bin/tini-static /usr/bin/tini
COPY --from=build /src/apps/desktop/dist/server/web /app/web
USER 1000:1000
ENV WEB_HOST=0.0.0.0 WEB_PORT=47190
EXPOSE 47190
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["bun", "-e", "process.exit((await fetch(`http://127.0.0.1:${process.env.WEB_PORT}/favicon.ico`)).ok ? 0 : 1)"]
ENTRYPOINT ["tini", "--", "bun", "--no-install", "/app/web/src/application/server.bun.js"]

# One daemon per user. All state, HOME and the Pi agent directory live on the /data volume.
# Debian slim, not distroless: `deploy.ts` runs its tools service and GnuPG (the off-site backup) from this image. Bot
# tools run in the person's sandbox (below), never here, in a team install.
FROM ${BUN_IMAGE}-slim AS daemon
RUN apt-get update && apt-get install -y --no-install-recommends gpg gpg-agent && rm -rf /var/lib/apt/lists/*
COPY --from=tini /usr/bin/tini-static /usr/bin/tini
COPY --from=build /src/apps/desktop/dist/server/daemon /app/daemon
COPY --chmod=755 deploy/docker/vinci.sh /usr/local/bin/vinci
COPY --chmod=755 deploy/docker/firewall-wait.sh /usr/local/bin/firewall-wait
# A fresh named volume copies these directories with their owner, so the daemon can write them. data/ipc exists so
# a nested mount of the owner-socket folder there does not make Docker create data/ as root. agents, home/.agents and
# bot-home exist for the sandbox's mounts of those subpaths; /run/sandbox is the folder the daemon shares with its sandbox.
RUN mkdir -p /data/home/.agents /data/agents /data/bot-home /data/pi /data/data/ipc /run/sandbox && chown -R 1000:1000 /data /run/sandbox
USER 1000:1000
WORKDIR /app
# DAEMON_SANDBOX_DIR here, not in daemon.yaml: every container of this image runs bot tools only in its sandbox, even
# under a stale or overridden daemon.yaml. The entry (vinci.sh) refuses to start the daemon unless a volume is
# mounted there, and waits for the firewall first; `vinci <command>` runs as given.
ENV DATA_DIR=/data HOME=/data/home PI_CODING_AGENT_DIR=/data/pi DAEMON_HOST=0.0.0.0 DAEMON_PORT=47191 DAEMON_SANDBOX_DIR=/run/sandbox
EXPOSE 47191
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["bun", "-e", "process.exit((await fetch(`http://127.0.0.1:${process.env.DAEMON_PORT}/health`)).ok ? 0 : 1)"]
ENTRYPOINT ["tini", "--", "vinci"]

FROM ${NODE_IMAGE} AS node
FROM ${UV_IMAGE} AS uv

# A person's sandbox: their bots' read, write, edit and bash run here through pi-env, and their command-type MCP servers
# through sandbox.sh's `run`, never in the daemon. No Vinci code, no keys, no app database, no owner socket: only
# the bot folders (/data/agents), shared skills (/data/home/.agents, read only) and the bots' home (/home/bot, bot-home
# of the volume) of that person's volume, and /run/sandbox, the daemon's folder, read only. A base for office and coding
# work: Bun, Node with npm, Python with pip, venv and uv, git, curl, wget, jq, ripgrep, sqlite3, zip, poppler (Pi's read
# extracts a PDF's text with pdftotext; pdftoppm renders scanned pages for it) and the usual text
# tools; no compilers. socat links the sandbox to its daemon (deploy/docker/sandbox.sh). /run/sandbox is owned by uid
# 1000 here too: Docker fills a new shared volume from whichever of the two containers it creates first. No file keeps
# a setuid or setgid bit, and nothing runs as root, so apt and dpkg cannot install anything.
FROM ${BUN_IMAGE}-slim AS sandbox
RUN apt-get update && apt-get install -y --no-install-recommends \
      socat git curl wget ca-certificates jq ripgrep unzip zip xz-utils bzip2 file less patch procps sqlite3 poppler-utils \
      python3 python3-pip python3-venv \
 && rm -rf /var/lib/apt/lists/* \
 && rm /usr/lib/python3.*/EXTERNALLY-MANAGED \
 && find / -xdev -perm /6000 -type f -exec chmod ug-s {} + \
 && git config --file /etc/skel/.gitconfig init.defaultBranch main \
 && mkdir -p /data/agents /data/home/.agents /home/bot /run/sandbox && chown -R 1000:1000 /data /home/bot /run/sandbox
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
COPY --from=uv /uv /uvx /usr/local/bin/
COPY --from=tini /usr/bin/tini-static /usr/bin/tini
COPY --from=pi-env --chmod=755 /pi-env /usr/local/bin/pi-env
COPY --chmod=755 deploy/docker/sandbox.sh /usr/local/bin/sandbox
COPY --chmod=755 deploy/docker/firewall-wait.sh /usr/local/bin/firewall-wait
USER 1000:1000
WORKDIR /data/agents
# Everything a bot installs goes under its home, which persists: npm i -g, pip install --user, uv tool install and
# bun add -g put programs in ~/.local/bin or ~/.bun/bin, both on PATH. Caches go to ~/.cache, which backups leave out.
# Debian's pip refuses user installs by default (EXTERNALLY-MANAGED, removed above); the system's packages stay
# read-only either way. The Bun image's BUN_INSTALL_BIN is /usr/local/bin, which is read-only here.
ENV HOME=/home/bot \
    XDG_CONFIG_HOME=/home/bot/.config XDG_CACHE_HOME=/home/bot/.cache XDG_DATA_HOME=/home/bot/.local/share XDG_STATE_HOME=/home/bot/.local/state \
    PATH=/home/bot/.local/bin:/home/bot/.bun/bin:/home/bot/.local/share/pnpm:/usr/local/bin:/usr/bin:/bin \
    NPM_CONFIG_PREFIX=/home/bot/.local NPM_CONFIG_CACHE=/home/bot/.cache/npm PNPM_HOME=/home/bot/.local/share/pnpm \
    BUN_INSTALL=/home/bot/.bun BUN_INSTALL_BIN=/home/bot/.bun/bin BUN_INSTALL_CACHE_DIR=/home/bot/.cache/bun
# Healthy while it holds a connection to its daemon's exec.sock; probed every second while starting.
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --start-interval=1s \
  CMD ["/usr/local/bin/sandbox", "health"]
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/sandbox"]

FROM ${DOCKER_CLI_IMAGE} AS docker-cli

# The provisioner: adds and removes people for the hub by running scripts/deploy.ts apply with the Docker CLI and
# Compose, the same code path as by hand. It holds the Docker socket, so it serves nothing but its narrow API.
# Root without capabilities: it reads root's /opt/vinci/.env and the Docker socket as their owner.
FROM ${BUN_IMAGE}-distroless AS provisioner
COPY --from=tini /usr/bin/tini-static /usr/bin/tini
COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker-cli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
COPY scripts/deploy.ts /app/deploy.ts
USER 0:0
WORKDIR /opt/vinci
ENV HOME=/tmp PROVISIONER_PORT=47193
EXPOSE 47193
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["bun", "-e", "process.exit((await fetch(`http://127.0.0.1:${process.env.PROVISIONER_PORT}/health`, { headers: { authorization: `Bearer ${process.env.PROVISIONER_TOKEN}` } })).ok ? 0 : 1)"]
ENTRYPOINT ["tini", "--", "bun", "--no-install", "/app/deploy.ts", "provisioner"]

# The firewall: keeps bots off the server's internal addresses with iptables rules for every daemon bridge, set by
# scripts/deploy.ts firewall. Its health check puts back missing rules every 2 s and fails when it had to, so Compose
# starts no daemon meanwhile. Runs on the host network with NET_ADMIN only; it serves nothing and holds no secret. It
# uses Debian's iptables-nft, next to Docker's chains.
FROM ${BUN_IMAGE}-slim AS firewall
RUN apt-get update && apt-get install -y --no-install-recommends iptables && rm -rf /var/lib/apt/lists/*
COPY --from=tini /usr/bin/tini-static /usr/bin/tini
COPY scripts/deploy.ts /app/deploy.ts
USER 0:0
ENV HOME=/tmp
HEALTHCHECK --interval=2s --timeout=5s --start-period=10s --start-interval=1s --retries=1 \
  CMD ["bun", "--no-install", "/app/deploy.ts", "firewall", "check"]
ENTRYPOINT ["tini", "--", "bun", "--no-install", "/app/deploy.ts", "firewall"]

FROM composer:2 AS api-dependencies
WORKDIR /app
COPY apps/api/composer.json apps/api/composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction

# Apache hands PHP the Authorization header only through SetEnvIf: the hub's bearer token for /internal. Neither Apache
# nor PHP names itself or its version in a header or an error page, and PHP never prints an error (php.ini-production).
FROM php:8.4-apache AS api
RUN apt-get update \
 && apt-get install -y --no-install-recommends libpq-dev \
 && docker-php-ext-install pdo_pgsql pcntl \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /var/www/html
COPY --from=api-dependencies /app/vendor ./vendor
COPY apps/api/artisan apps/api/composer.json ./
COPY apps/api/app ./app
COPY apps/api/bootstrap ./bootstrap
COPY apps/api/config ./config
COPY apps/api/database ./database
COPY apps/api/public ./public
COPY apps/api/resources ./resources
COPY packages/i18n/messages ./resources/messages
COPY apps/api/routes ./routes
RUN mkdir -p storage/oauth && chown www-data:www-data storage/oauth \
 && mkdir bootstrap/cache \
 && php artisan package:discover --no-ansi \
 && sed -i 's/Listen 80/Listen 8080/' /etc/apache2/ports.conf \
 && sed -i 's|\*:80>|*:8080>|; s|DocumentRoot /var/www/html|DocumentRoot /var/www/html/public|' /etc/apache2/sites-available/000-default.conf \
 && printf 'ServerName localhost\nSetEnvIf Authorization "(.+)" HTTP_AUTHORIZATION=$1\n<Directory /var/www/html/public>\nFallbackResource /index.php\nOptions -Indexes\n</Directory>\n' > /etc/apache2/conf-enabled/vinci-api.conf \
 && sed -i 's/^ServerTokens .*/ServerTokens Prod/; s/^ServerSignature .*/ServerSignature Off/' /etc/apache2/conf-enabled/security.conf \
 && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
 && printf 'expose_php = Off\npost_max_size = 51M\n' > "$PHP_INI_DIR/conf.d/vinci-api.ini"
# A login is a Laravel session in PostgreSQL (SESSION_DRIVER database, the sessions table) behind the encrypted
# vinci_session cookie, for 7 days; the login rate limiter counts there too (CACHE_STORE database), shared by every
# Apache worker. Nothing is written inside the read-only root.
ENV APP_NAME=Vinci VIEW_COMPILED_PATH=/tmp/vinci-views APP_ENV=production LOG_CHANNEL=stderr CACHE_STORE=database \
    SESSION_DRIVER=database SESSION_COOKIE=vinci_session SESSION_LIFETIME=10080 SESSION_SECURE_COOKIE=true \
    APACHE_PID_FILE=/tmp/apache2.pid APACHE_RUN_DIR=/tmp APACHE_LOCK_DIR=/tmp
USER www-data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=4s --start-period=10s --start-interval=1s \
  CMD ["php", "-r", "exit(file_get_contents('http://127.0.0.1:8080/') === 'ok' ? 0 : 1);"]
# Migrations run at every start, before Apache serves anything.
CMD ["sh", "-c", "mkdir -p -m 700 /tmp/vinci-views && (test -s storage/oauth/oauth-private.key && test -s storage/oauth/oauth-public.key || php artisan passport:keys --force) && php artisan migrate --force --no-interaction && exec apache2-foreground"]

FROM python:3.12-slim-bookworm AS indexer
COPY --from=ghcr.io/astral-sh/uv:0.9.7 /uv /usr/local/bin/uv
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-eng tesseract-ocr-por tesseract-ocr-deu \
    libreoffice-writer libreoffice-calc libreoffice-impress libglib2.0-0 libgl1 \
    fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea fonts-dejavu-core fonts-noto-core \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY apps/indexer/pyproject.toml apps/indexer/uv.lock ./
RUN uv sync --frozen --no-dev
COPY apps/indexer/indexer ./indexer
RUN useradd --create-home --uid 1000 indexer && mkdir -p /models && chown indexer:indexer /models
USER indexer
ENV INDEXER_HOST=0.0.0.0 PATH="/app/.venv/bin:$PATH" HF_HOME=/models/huggingface DOCLING_ARTIFACTS_PATH=/models/docling \
    HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false PYTHONUNBUFFERED=1
EXPOSE 8001
RUN python -m indexer.provision
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1
CMD ["python", "-m", "indexer.server"]
