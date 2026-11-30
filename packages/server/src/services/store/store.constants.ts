export const STORE = {
  prefix: '/internal/daemon',
  timeoutMs: 15_000,
  startupWaitMs: 25_000,
  startupRetryMs: 1000,
  globalReloadMs: 30_000,
  refused: 'The API refused',
} as const;
