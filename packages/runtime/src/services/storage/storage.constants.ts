export const STORAGE = {
  current: 'runtime.sql',
  carry: 'carry.json',
  sidecars: ['', '-wal', '-shm'],
  telemetryPrefix: '/internal/daemon/bots',
  telemetryTimeoutMs: 15_000,
  telemetryForwardMs: 2000,
  telemetryBatch: 500,
  telemetryBatchBytes: 2 * 1024 * 1024,
  telemetryRefused: 'The API refused',
  telemetryBufferRows: 10_000,
  telemetryRetentionMs: Number.MAX_SAFE_INTEGER,
} as const;
