import { daemonActionDoor } from './daemon-action.door';
import { daemonActionResolve } from './daemon-action.resolve';
import type * as DaemonTypes from '../../types/daemon.types';

export function makeDaemonService({ accounts }: DaemonTypes.DaemonServiceParams): DaemonTypes.DaemonService {
  const deps: DaemonTypes.DaemonServiceDeps = { accounts, state: { pins: null, checked: new Map(), saving: Promise.resolve() } };

  return {
    actions: {
      resolve: (input) => daemonActionResolve(deps, input),
      door: (input) => daemonActionDoor(deps, input),
      forget: ({ user }) => {
        deps.state.checked.delete(user.id);
      },
    },
  };
}
