import { commandExecute } from '@repo/contracts/universal';
import { z } from 'zod';
import type { ActivityService } from '../services/activity/activity.service';
import type { ArtifactService } from '../services/artifact/artifact.service';
import type { AttachmentService } from '../services/attachment/attachment.service';
import type { AuthService } from '../services/auth/auth.service';
import type { AvatarService } from '../services/avatar/avatar.service';
import type { BotService } from '../services/bot/bot.service';
import type { CallService } from '../services/call/call.service';
import type { ConversationService } from '../services/conversation/conversation.service';
import type { CredentialsService } from '../services/credentials/credentials.service';
import type { InstructionService } from '../services/instruction/instruction.service';
import type { LimitService } from '../services/limit/limit.service';
import type { LinkService } from '../services/link/link.service';
import type { McpAuthService } from '../services/mcp/mcp-auth.service';
import type { McpService } from '../services/mcp/mcp.service';
import type { NotificationService } from '../services/notification/notification.service';
import type { PluginService } from '../services/plugin/plugin.service';
import type { RoutineService } from '../services/routine/routine.service';
import type { SecretService } from '../services/secret/secret.service';
import type { ServerService } from '../services/server/server.service';
import type { SettingsService } from '../services/settings/settings.service';
import type { SidebarSectionService } from '../services/sidebar-section/sidebar-section.service';
import type { SkillService } from '../services/skill/skill.service';
import type { SpeechService } from '../services/speech/speech.service';
import type { TodoService } from '../services/todo/todo.service';
import type { ToolService } from '../services/tool/tool.service';
import type { TranscriptionService } from '../services/transcription/transcription.service';
import type { WorkspaceService } from '../services/workspace/workspace.service';
import type { RequestHeadersPluginContext, ResponseHeadersPluginContext } from '@orpc/server/plugins';
import type { contract, Device } from '@repo/contracts/universal';
import type { ProviderService, RuntimeService } from '@repo/runtime/server';

export interface RpcContext extends RequestHeadersPluginContext, ResponseHeadersPluginContext {
  server: ServerService;
  limits: LimitService;
  links: LinkService;
  providers: ProviderService;
  mcpAuth: McpAuthService;
  routines: RoutineService;
  todos: TodoService;
  activity: ActivityService;
  artifacts: ArtifactService;
  notifications: NotificationService;
  attachments: AttachmentService;
  avatars: AvatarService;
  auth: AuthService;
  settings: SettingsService;
  credentials: CredentialsService;
  secrets: SecretService;
  isLocal: boolean;
  peerAddress: string | null;
  runtime: RuntimeService;
  tools: ToolService;
  transcription: TranscriptionService;
  speech: SpeechService;
  call: CallService;
  skills: SkillService;
  plugins: PluginService;
  instructions: InstructionService;
  mcp: McpService;
  bots: BotService;
  sidebarSections: SidebarSectionService;
  conversation: ConversationService;
  workspace: WorkspaceService;
}

export const rpcLocalReset = commandExecute.extend({ name: z.literal('reset'), arguments: z.undefined().optional() });

export type RpcLocalRule = true | z.ZodType;

export type RpcLocalAllowlist = { [Area in keyof typeof contract]?: { [Name in keyof (typeof contract)[Area]]?: RpcLocalRule } };

export interface RpcLocalAuthorizeParams {
  isLocal: boolean;
  path: readonly string[];
  input: Parameters<z.ZodType['safeParse']>[0];
}

export interface RpcOwnerContext {
  device: Device | null;
}

export interface RpcTeamRefuseParams {
  context: Pick<RpcContext, 'isLocal'>;
  path: string;
  changes: () => boolean | Promise<boolean>;
}
