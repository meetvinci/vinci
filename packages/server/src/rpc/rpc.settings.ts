import { localRouter } from './rpc.procedures';

export const settings = {
  reload: localRouter.settings.reload.handler(async ({ context }) => context.settings.actions.reload()),
};
