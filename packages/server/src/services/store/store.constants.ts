export const STORE = {
  prefix: '/internal/daemon',
  timeoutMs: 15_000,
  startupWaitMs: 25_000,
  startupRetryMs: 1000,
  globalReloadMs: 30_000,
  refused: 'The API refused',
  modesChanged: 'The section modes changed since this daemon read them',
} as const;
