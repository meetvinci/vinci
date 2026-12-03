# Describing Vinci data tools

Use this reference when changing what agents discover through `tools/list`. The catalog lives in the `TOOLS` list of [DataModelTool.php](../../apps/api/app/Mcp/DataModelTool.php), which also builds the data model tools' schemas and annotations, and in the `OPERATIONS` lists of [Files.php](../../apps/api/app/Files.php) and [FileSearch.php](../../apps/api/app/FileSearch.php), whose tools [DataTool.php](../../apps/api/app/Mcp/DataTool.php) builds. The server's instructions are in [DataServer.php](../../apps/api/app/Mcp/DataServer.php). MCP carries the description and input schema to the client before the agent chooses a tool. [MCP tool discovery](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#listing-tools)

## Choosing a tool

Lead with the task and its distinguishing input. For example, an agent that knows a file ID can read it with `get_file`. An agent that knows only what a file says finds it with `search_files`. Put a filter's meaning beside its argument. Keep server-wide instructions for conventions shared across tools. These are Vinci applications of Pocock's guidance on selection cues and co-location, and Anthropic's guidance on distinct purposes and unambiguous parameter descriptions. [Writing for agents](https://github.com/mattpocock/skills/blob/main/skills/productivity/writing-for-agents/SKILL.md) · [Writing effective tools](https://www.anthropic.com/research/writing-tools-for-agents)

## Constructing a call

Describe the required object arguments in JSON Schema. Encode supported enum values, bounds and nested objects where the server enforces them. Explain what identifiers refer to and what omitting a patch field does. Keep argument examples beside the tool that accepts them. [MCP tool schema](https://modelcontextprotocol.io/specification/2026-07-28/schema#tool) · [Laravel MCP input schemas and validation](https://laravel.com/docs/13.x/mcp#tool-input-schemas) · [Anthropic tool examples](https://www.anthropic.com/research/advanced-tool-use)

## Handling results and retries

Describe the IDs or continuation values the caller needs next. When declaring an output schema, emit conforming structured results. Including serialized JSON text alongside structured results lets older clients read them too. Distinguish cursor-based catalog discovery from the data API's page numbers. [MCP structured content](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#structured-content) · [MCP pagination](https://modelcontextprotocol.io/specification/2025-11-25/server/utilities/pagination) · [Vinci data API](../../apps/api/README.md)

For a recoverable validation or business-rule failure, return a tool result with `isError: true` and a corrective detail. Name the argument that failed and what it accepts. An unknown tool name or malformed protocol message belongs to the JSON-RPC error path. [MCP error handling](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#error-handling) · [Anthropic on actionable errors](https://www.anthropic.com/research/writing-tools-for-agents)

## Describing effects

Use `readOnlyHint` for reads. A mutation advertised as additive must preserve existing data. Claim idempotence only when repeating the same arguments produces no additional effects. A finite replay window belongs in the description. The tools operate on one Vinci install, so `openWorldHint: false` describes their reach. Clients treat these annotations as hints and the server enforces access. [MCP ToolAnnotations](https://modelcontextprotocol.io/specification/2026-07-28/schema#toolannotations)
