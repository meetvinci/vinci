import { openNodeSqliteStorage } from '@earendil-works/pi-durable/storage/sqlite/node';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { match } from 'ts-pattern';
import * as StorageTypes from '../../types/storage.types';
import { makeStorageTelemetryService } from './storage-telemetry.service';
import { STORAGE } from './storage.constants';
import { storageDriverRequest } from './storage.driver';

export function makeStorageService({ root, api }: StorageTypes.StorageServiceParams): StorageTypes.StorageService {
  return {
    open: async ({ botId }) => {
      await mkdir(join(root, botId), { recursive: true, mode: 0o700 });
      return openNodeSqliteStorage(join(root, botId, STORAGE.current));
    },
    openTelemetry: ({ botId }) => makeStorageTelemetryService({ botId, api }),
    reset: async ({ botId }) => {
      // SAFETY: the bot's telemetry goes first, so a failure leaves its history whole rather than half cleared.
      await storageDriverRequest({
        api,
        method: 'DELETE',
        path: `/${botId}/telemetry`,
      }, StorageTypes.storageEmpty);
      const files = STORAGE.sidecars.map((suffix) => `${STORAGE.current}${suffix}`);
      await Promise.all(files.map((file) => rm(join(root, botId, file), { force: true })));
    },
    remove: async ({ botId }) => {
      await rm(join(root, botId), { recursive: true, force: true });
    },
    saveCarry: async ({ botId, carry }) => {
      const path = join(root, botId, STORAGE.carry);
      await writeFile(`${path}.tmp`, JSON.stringify(carry), { mode: 0o600 });
      await rename(`${path}.tmp`, path);
    },
    readCarry: async ({ botId }) => {
      try {
        return JSON.parse(await readFile(join(root, botId, STORAGE.carry), 'utf8'));
      } catch (error) {
        return match(error)
          .with({ code: 'ENOENT' }, () => null)
          .otherwise(() => {
            throw error;
          });
      }
    },
    removeCarry: async ({ botId }) => {
      await rm(join(root, botId, STORAGE.carry), { force: true });
    },
  };
}
