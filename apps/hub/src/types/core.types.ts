import type { AccountsService } from '../services/accounts/accounts.service';
import type { AuditService } from '../services/audit/audit.service';
import type { PairingService } from '../services/pairing/pairing.service';
import type { ProvisionerService } from '../services/provisioner/provisioner.service';
import type { AccountsSession } from './accounts.types';
import type { AdminService } from './admin.types';
import type { DaemonService } from './daemon.types';
import type { GlobalService } from './global.types';
import type { User, UserDaemon, UserService } from './user.types';
import type { AdminOutsideInput, ConversationTarget } from '@repo/contracts/universal';

export interface CoreServices {
  users: UserService;
  daemons: DaemonService;
  global: GlobalService;
  pairing: PairingService;
  admins: AdminService;
  provisioner: ProvisionerService;
  accounts: AccountsService;
  audit: AuditService;
}

export interface CoreIncoming {
  request: Request;
  publicUrl: URL;
}

export interface CoreForward extends CoreIncoming {
  url: URL;
}

export interface CoreAdminContext extends CoreForward {
  identity: AccountsSession;
}

export interface CoreDataRoute {
  kind: 'json' | 'download' | 'upload';
  methods: string[];
  path: RegExp;
}

export interface CoreDataFetch {
  headers: Headers;
  timeoutMs: number;
}

export interface CoreRefusal {
  email: string;
  reason: 'no-user' | 'not-admin' | 'sign-in-off';
}

export interface CoreAdminChange {
  action: string;
  detail?: string | null;
  userId?: string | null;
  botId?: string | null;
}

export interface CoreAuditOutside {
  target: AdminOutsideInput;
  user: UserDaemon | null;
}

export interface CoreAdminRelay {
  id: string;
  procedure: string;
  change: CoreAdminChange | null;
}

export interface CoreAdminUsers {
  id: string | undefined;
  change: CoreAdminChange;
}

export interface CoreAdminAvatar {
  id: string;
  file: string;
}

export interface CoreAdminFile {
  id: string;
  botId: string;
  attachmentId: string;
  isPoster: boolean;
}

export interface CoreAdminRead {
  body: string;
  isAudited: boolean;
  isWaiting: boolean;
  target: ConversationTarget | null;
}

export interface CoreContext extends CoreAdminContext {
  user: User;
}

export interface CoreSocket {
  identity: AccountsSession;
  userId: string;
  checker: Timer | null;
  target: string;
  origin: string | null;
  pending: CoreSocketMessage[];
  pendingBytes: number;
  upstream: WebSocket | null;
}

export type CoreSocketMessage = string | Uint8Array<ArrayBuffer>;
