#!/bin/bash
# Checkout lifecycle for Orca: setup and archive. orca.yaml at the repo root calls it.
#
# Each checkout keeps its dev state in .local/ (git-ignored) and runs `bun run dev:web` on its own block of eight
# ports, from VINCI_DEV_PORT in its .env. The main checkout keeps the default block, 47190 to 47197, which the iOS and
# desktop apps in development point at. Each other worktree claims the first free block from 47500 up (past the
# desktop app's own ranges) in a registry every project on this machine shares: one file per port, holding the
# checkout's path. A claim whose checkout is gone is free again. Setup only prepares: nothing starts until
# `bun run dev:web`.
set -e

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"

DEV_PORT_MAIN=47190
DEV_PORT_FIRST=47500
DEV_PORT_LAST=48490
DEV_PORTS=8
DEV_BLOCK=10
REGISTRY="${XDG_STATE_HOME:-$HOME/.local/state}/worktree-ports/ports"
# Every container and network the dev stack makes carries it (scripts/api.ts, scripts/hub.ts).
DOCKER_LABEL="vinci.dev.checkout=$ROOT"

# ─── Helpers ─────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[0;33m'; NC='\033[0m'
error() { echo -e "${RED}x${NC} $1"; }
success() { echo -e "${GREEN}v${NC} $1"; }
warn() { echo -e "${YELLOW}!${NC} $1"; }

is_main_checkout() {
  [ "$(git rev-parse --absolute-git-dir)" = "$(cd "$(git rev-parse --git-common-dir)" && pwd)" ]
}

main_checkout_path() {
  git worktree list --porcelain | awk '/^worktree /{print $2; exit}'
}

env_value() {
  grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- || true
}

unset_env() {
  grep -vE "^#? ?$1=" .env > .env.tmp || true
  mv .env.tmp .env
}

set_env() {
  unset_env "$1"
  printf '%s=%s\n' "$1" "$2" >> .env
}

port_in_use() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
  else
    (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
  fi
}

# The checkout that claimed a port, or nothing. Claims of checkouts that are gone are dropped.
port_owner() {
  local file="$REGISTRY/$1" owner
  [ -f "$file" ] || return 0
  owner=$(cat "$file")
  if [ -d "$owner" ]; then echo "$owner"; else rm -f "$file"; fi
}

release_ports() {
  local file
  for file in "$REGISTRY"/*; do
    [ -f "$file" ] && [ "$(cat "$file")" = "$ROOT" ] && rm -f "$file"
  done
  return 0
}

# Claims all eight ports of the block at $1 for this checkout, or none.
claim_block() {
  local base=$1 port owner held
  for ((port = base; port < base + DEV_PORTS; port++)); do
    owner=$(port_owner "$port")
    if [ -n "$owner" ]; then [ "$owner" = "$ROOT" ] || return 1; continue; fi
    port_in_use "$port" && return 1
  done
  for ((port = base; port < base + DEV_PORTS; port++)); do
    [ "$(port_owner "$port")" = "$ROOT" ] && continue
    if ! (set -C; echo "$ROOT" > "$REGISTRY/$port") 2>/dev/null; then
      for ((held = base; held < port; held++)); do
        rm -f "$REGISTRY/$held"
      done
      return 1
    fi
  done
}

# Prints this worktree's first port: the block it already holds, else the first free one.
dev_port() {
  local current base
  mkdir -p "$REGISTRY"
  current=$(env_value VINCI_DEV_PORT)
  if [ -n "$current" ] && claim_block "$current" 2>/dev/null; then
    echo "$current"
    return
  fi
  release_ports
  for ((base = DEV_PORT_FIRST; base <= DEV_PORT_LAST; base += DEV_BLOCK)); do
    if claim_block "$base"; then
      echo "$base"
      return
    fi
  done
  error "No free block of $DEV_PORTS ports from $DEV_PORT_FIRST to $DEV_PORT_LAST" >&2
  return 1
}

# The `bun scripts/hub.ts dev` processes running from this checkout.
dev_pids() {
  local pid cwd
  for pid in $(pgrep -f 'scripts/hub\.ts dev' || true); do
    if [ -d "/proc/$pid" ]; then
      cwd=$(readlink "/proc/$pid/cwd" || true)
    else
      cwd=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')
    fi
    # `bun run dev:web` runs it from the root; turbo (dev:all) from apps/hub.
    case "$cwd" in "$ROOT" | "$ROOT/apps/hub") echo "$pid" ;; esac
  done
  return 0
}

descendants() {
  local child
  for child in $(pgrep -P "$1" || true); do
    descendants "$child"
    echo "$child"
  done
}

# ─── Setup ───────────────────────────────────────────
setup_main() {
  command -v bun >/dev/null 2>&1 || { error "bun not found"; exit 1; }

  local source="${ORCA_ROOT_PATH:-$(main_checkout_path)}" port
  echo "Setting up $(basename "$ROOT")"

  # 1. Environment
  if [ -f .env ]; then
    success ".env already present"
  elif [ "$source" != "$ROOT" ] && [ -f "$source/.env" ]; then
    cp "$source/.env" .env
    success "Copied .env from $source"
  else
    cp .env.example .env
    warn "Copied .env.example to .env: fill it in"
  fi

  # 2. Ports: the main checkout keeps the default block.
  if is_main_checkout; then
    port=$DEV_PORT_MAIN
    unset_env VINCI_DEV_PORT
  else
    port=$(dev_port)
    set_env VINCI_DEV_PORT "$port"
  fi
  success "Dev ports $port to $((port + DEV_PORTS - 1)), state in .local/"

  # 3. Dependencies and agent links
  bun install < /dev/null || { error "bun install failed"; exit 1; }
  bun run agents:sync < /dev/null || warn "agents:sync failed"

  # 4. Plans are local and git-ignored: share the main checkout's folder
  if [ "$source" != "$ROOT" ] && [ -d "$source/.agents/plans" ] && [ ! -L .agents/plans ]; then
    rm -rf .agents/plans
    ln -s "$source/.agents/plans" .agents/plans
    success "Linked .agents/plans"
  fi

  # 5. State file
  cat > .agents/state.md <<EOF
# Workspace: $(basename "$ROOT")

| Resource | Value |
| -------- | ----- |
| Web (dev door) | <http://localhost:$port> |
| Daemon | <http://localhost:$((port + 1))> |
| Hub | <http://localhost:$((port + 2))> |
| Vite | <http://localhost:$((port + 3))> |
| Sandbox relays | \`$((port + 4))\`, \`$((port + 5))\` |
| Laravel API | <http://127.0.0.1:$((port + 6))> |
| PostgreSQL | \`127.0.0.1:$((port + 7))\` |
| Data | \`.local/\` (API and PostgreSQL in \`.local/api/\`) |

\`bun run dev:web\` starts the stack on these ports. \`./scripts/workspace.sh archive\` stops it and removes its containers.

Setup: $(date -Iseconds)
EOF

  echo ""
  echo "Ready. Start the dev stack with: bun run dev:web"
}

# ─── Archive ─────────────────────────────────────────
# Stops this checkout's stack and removes its containers, networks and volumes; nothing of another checkout.
archive_main() {
  if is_main_checkout; then
    echo "Main checkout: nothing to archive."
    exit 0
  fi

  local pids pid waited=0
  read -ra pids <<< "$(dev_pids | tr '\n' ' ')"
  if [ ${#pids[@]} -gt 0 ]; then
    echo "Stopping the dev stack (${pids[*]})"
    kill -TERM "${pids[@]}" 2>/dev/null || true
    while [ $waited -lt 30 ] && [ -n "$(dev_pids)" ]; do
      sleep 1
      waited=$((waited + 1))
    done
    for pid in $(dev_pids); do
      warn "Still running after ${waited}s: killing $pid and its processes"
      read -ra pids <<< "$(descendants "$pid" | tr '\n' ' ')"
      kill -KILL "${pids[@]}" "$pid" 2>/dev/null || true
    done
  fi

  if docker info >/dev/null 2>&1; then
    local containers networks volumes
    read -ra containers <<< "$(docker ps --all --quiet --filter "label=$DOCKER_LABEL" | tr '\n' ' ')"
    [ ${#containers[@]} -eq 0 ] || docker rm --force --volumes "${containers[@]}" >/dev/null
    read -ra networks <<< "$(docker network ls --quiet --filter "label=$DOCKER_LABEL" | tr '\n' ' ')"
    [ ${#networks[@]} -eq 0 ] || docker network rm "${networks[@]}" >/dev/null
    read -ra volumes <<< "$(docker volume ls --quiet --filter "label=$DOCKER_LABEL" | tr '\n' ' ')"
    [ ${#volumes[@]} -eq 0 ] || docker volume rm "${volumes[@]}" >/dev/null
    success "Removed ${#containers[@]} containers, ${#networks[@]} networks, ${#volumes[@]} volumes"
  else
    warn "Docker is not running: no containers to remove"
  fi

  release_ports
  success "Released the dev ports"
}

case "${1:-}" in
  setup)   setup_main ;;
  archive) archive_main ;;
  *)       error "Usage: $0 {setup|archive}"; exit 1 ;;
esac
