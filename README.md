# Vinci

Your own bots, on your own server. For a small team, or just for you.

Vinci runs on a Linux server with Docker. Each person gets their own container, and each bot is a persistent [Pi](https://github.com/earendil-works/pi) agent. The install's Laravel API handles the login, with email and password.

It is an early version, meant for people who trust each other.

## Install

Start with the [install overview](docs/install/index.md): how login works, the three ways to install, and how to upgrade. Then follow the [install guide](docs/install/install.md). Running an install: [admin tasks](docs/install/admin.md), [upgrades](docs/install/admin.md#upgrades) and [troubleshooting](docs/install/troubleshooting.md).

## Develop

You need [Bun](https://bun.sh) 1.4 and Docker running (OrbStack or Docker Desktop): `bun run dev:web` starts PostgreSQL and the Laravel API in containers.

```bash
git clone git@github.com:meetvinci/vinci.git && cd vinci
bun install
cp .env.example .env
bun run dev:web
```

Open the login link it prints. Before a pull request, run `bun run check` and `bun run lint`.

The stack keeps its state in `.local/` in the checkout and uses ports 47190 to 47197. In another worktree, `./scripts/workspace.sh setup` gives it its own ports (in its `.env`) and `./scripts/workspace.sh archive` stops it and removes its containers. Data in `~/.config/vinci-dev` is no longer read and can be deleted.

## License

MIT. See [LICENSE](LICENSE).

Vinci started as a fork of [orbs](https://github.com/nikuscs/orbs) by [nikuscs](https://github.com/nikuscs). Thank you.

The avatar blob engine in `packages/avatar-blobs/` is by Jérémy Perret, also MIT.
