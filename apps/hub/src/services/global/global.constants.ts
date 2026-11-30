import { adminReadSection } from '@repo/contracts/universal';
import type { AdminSectionId } from '@repo/contracts/universal';

export const GLOBAL = {
  socketOrigin: 'http://localhost',
  sections: [
    { id: 'models', procedures: ['providers/', 'models/'] },
    { id: 'chat', procedures: ['conversation/settings', 'conversation/configure'] },
    { id: 'tools', procedures: ['tools/settings', 'tools/configure', 'tools/control', 'tools/trust', 'transcription/settings', 'transcription/configure', 'calls/settings', 'calls/configure', 'speech/settings', 'speech/configure'] },
    { id: 'secrets', procedures: ['secrets/', 'credentials/'] },
    {
      id: 'sources',
      procedures: [
        'skills/settings',
        'skills/configure',
        'instructions/settings',
        'instructions/configure',
        'plugins/settings',
        'plugins/configure',
        'mcp/settings',
        'mcp/configure',
      ],
    },
  ] satisfies { id: AdminSectionId; procedures: string[] }[],
  readSections: new Set<AdminSectionId>(adminReadSection.options),
  reads: ['list', 'settings', 'session'],
  ownWrites: ['secrets/remove'],
  errorMaxLength: 300,
  startAttempts: 30,
  startRetryMs: 2000,
  startWaitMs: 120_000,
  startCopyAttempts: 5,
};
