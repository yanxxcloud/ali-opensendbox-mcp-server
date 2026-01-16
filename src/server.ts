/**
 * MCP Server Configuration and Tool Registration
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { OpenSandboxClient, createClientFromEnv } from './client/opensandbox.js';
import { registerSandboxTools } from './tools/sandbox.js';
import { registerCommandTools } from './tools/command.js';
import { registerFileTools } from './tools/file.js';

export interface ServerOptions {
  name?: string;
  version?: string;
  client?: OpenSandboxClient;
}

/**
 * Create and configure the MCP Server with all tools registered
 */
export function createServer(options: ServerOptions = {}): McpServer {
  const {
    name = 'opensandbox-mcp-server',
    version = '1.0.0',
    client = createClientFromEnv(),
  } = options;

  // Create MCP Server instance
  const server = new McpServer({
    name,
    version,
  });

  // Register all tools
  registerSandboxTools(server, client);
  registerCommandTools(server, client);
  registerFileTools(server, client);

  return server;
}
