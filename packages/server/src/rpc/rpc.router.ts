import { activity } from './rpc.activity';
import { artifacts } from './rpc.artifacts';
import { attachments } from './rpc.attachments';
import { avatars } from './rpc.avatars';
import { bots } from './rpc.bots';
import { calls } from './rpc.calls';
import { commands } from './rpc.commands';
import { conversation } from './rpc.conversation';
import { credentials } from './rpc.credentials';
import { devices } from './rpc.devices';
import { instructions } from './rpc.instructions';
import { limits } from './rpc.limits';
import { links } from './rpc.links';
import { mcp } from './rpc.mcp';
import { mcpAuth } from './rpc.mcp-auth';
import { models } from './rpc.models';
import { notifications } from './rpc.notifications';
import { pairing } from './rpc.pairing';
import { plugins } from './rpc.plugins';
import { rpcRouter } from './rpc.procedures';
import { providers } from './rpc.providers';
import { routines } from './rpc.routines';
import { secrets } from './rpc.secrets';
import { rpcServer } from './rpc.server';
import { settings } from './rpc.settings';
import { sidebarSections } from './rpc.sidebar-sections';
import { skills } from './rpc.skills';
import { speech } from './rpc.speech';
import { todos } from './rpc.todos';
import { tools } from './rpc.tools';
import { transcription } from './rpc.transcription';
import { workspace } from './rpc.workspace';

export const router = rpcRouter.router({
  server: rpcServer,
  limits,
  links,
  providers,
  mcpAuth,
  routines,
  todos,
  activity,
  attachments,
  avatars,
  artifacts,
  bots,
  commands,
  devices,
  notifications,
  conversation,
  sidebarSections,
  settings,
  credentials,
  secrets,
  pairing,
  tools,
  transcription,
  calls,
  speech,
  skills,
  plugins,
  instructions,
  mcp,
  models,
  workspace,
});
