export const USER = {
  reloadCheckMs: 1000,
  idMaxLength: 63,
  reservedIds: ['template'],
  daemonUrl: (id: string) => `http://daemon-${id}:47191`,
  socketPath: (id: string) => `/ipc/${id}/rpc.sock`,
  socketOrigin: 'http://localhost',
};
