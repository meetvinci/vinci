import type { CredentialsService } from '../services/credentials/credentials.service';
import type { SecretService } from '../services/secret/secret.service';
import type { SettingsService } from '../services/settings/settings.service';
import type { Bot, McpSettings } from '@repo/contracts/universal';
import type { McpClientService, McpSource } from '@repo/runtime/server';

export interface McpServiceDeps {
  root: string;
  isSandboxed: boolean;
  dataServer?: { url: string; token: string };
  internalAllow: string[];
  settings: SettingsService;
  clients: McpClientService;
  credentials: CredentialsService;
  secrets: Pick<SecretService, 'queries'>;
}

export interface McpBotParams {
  bot: Pick<Bot, 'id' | 'inherit' | 'sharedMcp'>;
}

export interface McpPrepareParams extends McpBotParams {
  settings: McpSettings;
}

export interface McpTargetParams extends McpBotParams {
  name: string;
}

export interface McpConfigParams {
  botId: string;
  paths: string[];
  isInherited: boolean;
  sharedMcp: string[] | null;
}

export type McpFileServers = McpSource['servers'];

export type McpFileEntry = McpFileServers[string] | object;
