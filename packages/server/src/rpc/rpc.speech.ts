import { rpcTeamRefuse } from './rpc-team.utils';
import { authedRouter, ownerRouter } from './rpc.procedures';

export const speech = {
  settings: ownerRouter.speech.settings.handler(async ({ context }) => context.speech.queries.settings()),
  configure: ownerRouter.speech.configure.handler(async ({ context, input }) => {
    await rpcTeamRefuse({
      context,
      path: 'speech.configure',
      changes: async () => true,
    });
    return context.speech.actions.configure(input);
  }),
  speak: authedRouter.speech.speak.handler(({ context, input, signal }) => context.speech.actions.speak({ ...input, signal })),
};
