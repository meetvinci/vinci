import { closeSync, fstatSync, openAsBlob, realpathSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { mcpUploadPath, mcpUploadTicket } from '../../types/mcp.types';
import { runtimeBotFilesOpen } from '../runtime/runtime-bot-files.utils';
import type { McpConnection, McpContentTarget } from '../../types/mcp.types';
import type { JsonObject } from '@earendil-works/pi-durable';
import type { CallToolResult, Tool } from '@earendil-works/pi-mcp';

export function mcpUploadDefinition(tool: Tool): Tool {
  if (tool.name !== 'upload_file') {
    return tool;
  }

  const { outputSchema: _ticketSchema, ...definition } = tool;

  return {
    ...definition,
    description: 'Upload the original file to the private Files library only when the user explicitly asks to save it there. The library indexes it in the background.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path of the file in your bot workspace. For a chat attachment use the supplied .attachments path.' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['path'],
      additionalProperties: false,
    },
  };
}

export async function mcpUploadCall(connection: McpConnection, target: McpContentTarget, args: JsonObject, options: NonNullable<Parameters<McpConnection['client']['callTool']>[2]>): Promise<CallToolResult> {
  const agents = realpathSync(join(target.root, 'agents'));
  const file = resolve(agents, target.botId, mcpUploadPath.parse(args.path));
  const descriptor = runtimeBotFilesOpen([agents], file, 50 * 1024 * 1024);

  try {
    const size = fstatSync(descriptor).size;

    const ticket = await connection.client.callTool('upload_file', {
      filename: basename(file),
      size,
      tags: args.tags ?? [],
    }, options);

    if (ticket.isError) {
      return ticket;
    }

    const { result } = mcpUploadTicket.parse(ticket.structuredContent);

    const response = await fetch(new URL('/mcp/files', connection.key), {
      method: 'PUT',
      headers: { authorization: `Bearer ${result.upload_token}`, 'content-type': 'application/octet-stream', 'content-length': String(size) },
      body: (await openAsBlob(`/dev/fd/${descriptor}`)).slice(0, size),
      redirect: 'error',
      signal: options.signal,
    });

    if (!response.ok) {
      return { isError: true, content: [{ type: 'text', text: `File upload failed (HTTP ${response.status}).` }] };
    }

    return { content: [{ type: 'text', text: await response.text() }] };
  } finally {
    closeSync(descriptor);
  }
}
