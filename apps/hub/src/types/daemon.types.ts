import type { AccountsService } from '../services/accounts/accounts.service';
import type { UserDaemon } from './user.types';

export type DaemonPins = Record<string, string>;

export interface DaemonServiceParams {
  accounts: AccountsService;
}

export interface DaemonServiceDeps extends DaemonServiceParams {
  state: DaemonState;
}

export interface DaemonState {
  pins: DaemonPins | null;
  checked: Map<string, DaemonChecked>;
  saving: Promise<void>;
}

export interface DaemonTarget {
  url: string;
  serverId: string;
}

export interface DaemonChecked extends DaemonTarget {
  checkedAt: number;
}

export interface DaemonUserParams {
  user: UserDaemon;
}

export interface DaemonDoorParams extends DaemonUserParams {
  request: Request;
}

export interface DaemonService {
  actions: {
    resolve: (params: DaemonUserParams) => Promise<DaemonTarget>;
    door: (params: DaemonDoorParams) => Promise<Response>;
    forget: (params: DaemonUserParams) => void;
  };
}
