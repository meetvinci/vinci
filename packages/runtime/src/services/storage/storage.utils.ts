import * as StorageTypes from '../../types/storage.types';
import type { SqliteDatabase } from '@earendil-works/chord/sqlite';

export async function storageCountRows(database: SqliteDatabase): Promise<StorageTypes.StorageTelemetryCounts> {
  return StorageTypes.storageTelemetryCounts.parse(await database.get('SELECT (SELECT count(*) FROM telemetry_spans) AS spans, (SELECT count(*) FROM telemetry_metrics) AS metrics'));
}
