import { rpcTeamRefuse } from './rpc-team.utils';
import { authedRouter, ownerRouter } from './rpc.procedures';

export const calls = {
  settings: ownerRouter.calls.settings.handler(async ({ context }) => context.call.queries.settings()),
  configure: ownerRouter.calls.configure.handler(async ({ context, input }) => {
    await rpcTeamRefuse({
      context,
      path: 'calls.configure',
      changes: async () => true,
    });
    return context.call.actions.configure(input);
  }),
  start: authedRouter.calls.start.handler(async ({ context, input }) => context.call.actions.start(input)),
  end: authedRouter.calls.end.handler(async ({ context, input }) => context.call.actions.end(input)),
  notice: authedRouter.calls.notice.handler(({ context, input }) => context.call.actions.notice(input)),
  watch: authedRouter.calls.watch.handler(({ context, input, signal }) => context.call.queries.watch({ ...input, signal })),
};
