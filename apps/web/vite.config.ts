import { env } from '@repo/env/server';
import tailwindcss from '@tailwindcss/vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { createFilesPlugin } from './vite/files.vite.ts';
import { createI18nPlugin } from './vite/i18n.vite.ts';
import { createIconsPlugin } from './vite/icons.vite.ts';
import { createMarkdownPlugin } from './vite/markdown.vite.ts';
import { createReactPlugins } from './vite/react.vite.ts';
import { createTanstackStartPlugin } from './vite/tanstack-start.vite.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Without a hub (the desktop app's dev server), Vite proxies daemon paths to the local dev daemon; built web servers pick the paired daemon's address from the connection cookie.
const DEV_DAEMON = `http://127.0.0.1:${env.DAEMON_PORT}`;

const ENV_DIR = resolve(__dirname, '../..');

export default defineConfig(({ mode }) => {
  // One name per install: APP_NAME, which the daemon, hub and API read, also names the web app unless VITE_APP_NAME is set.
  const { APP_NAME, VITE_APP_NAME } = loadEnv(mode, ENV_DIR, ['APP_NAME', 'VITE_APP_NAME']);
  if (!VITE_APP_NAME && APP_NAME) {
    process.env.VITE_APP_NAME = APP_NAME;
  }

  return {
    clearScreen: false,
    envDir: ENV_DIR,
    server: {
      host: true,
      // Behind the dev hub (scripts/hub.ts dev), pages come through the hub, which relays no WebSocket to the web app: HMR connects to Vite's own port.
      hmr: env.WEB_HUB_URL ? { clientPort: env.WEB_PORT } : undefined,
      proxy: {
        '/rpc': { target: DEV_DAEMON, ws: true },
        '/files': { target: DEV_DAEMON },
        '/avatars': { target: DEV_DAEMON },
        '/health': { target: DEV_DAEMON },
        '/mcp/callback': { target: DEV_DAEMON },
      },
    },
    preview: {
      host: true,
    },
    plugins: [
      tailwindcss(),
      createTanstackStartPlugin(),
      createIconsPlugin(),
      createMarkdownPlugin(),
      createFilesPlugin(),
      createI18nPlugin(__dirname),
      ...createReactPlugins(),
    ],
    resolve: {
      tsconfigPaths: true,
    },
  };
});
