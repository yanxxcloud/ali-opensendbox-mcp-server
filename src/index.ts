#!/usr/bin/env node

/**
 * OpenSandbox MCP Server Entry Point
 * 
 * This MCP Server provides sandbox management, command execution,
 * and file operation capabilities through the OpenSandbox API.
 * 
 * Environment Variables:
 * - OPENSANDBOX_DOMAIN: OpenSandbox API domain (default: localhost:8080)
 * - OPENSANDBOX_API_KEY: API authentication key (optional)
 * - OPENSANDBOX_PROTOCOL: http or https (default: http)
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';

async function main(): Promise<void> {
  // Create the MCP server
  const server = createServer();

  // Create stdio transport for communication with MCP client
  const transport = new StdioServerTransport();

  // Connect the server to the transport
  await server.connect(transport);

  // Log startup info to stderr (stdout is reserved for MCP protocol)
  console.error('OpenSandbox MCP Server started');
  console.error(`Domain: ${process.env.OPENSANDBOX_DOMAIN || 'localhost:8080'}`);
  console.error(`Protocol: ${process.env.OPENSANDBOX_PROTOCOL || 'http'}`);
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.error('Shutting down...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.error('Shutting down...');
  process.exit(0);
});

// Run the server
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
