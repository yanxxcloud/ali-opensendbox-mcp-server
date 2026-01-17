/**
 * Sandbox Management MCP Tools
 */

import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { OpenSandboxClient } from '../client/opensandbox.js';
import { SandboxState } from '../types/index.js';

/**
 * Register sandbox management tools to the MCP server
 */
export function registerSandboxTools(
  server: McpServer,
  client: OpenSandboxClient
): void {
  // Create Sandbox
  server.tool(
    'sandbox_create',
    'Create a new sandbox instance with the specified Docker image',
    {
      image: z.object({
        uri: z.string().describe('The URI of the container image'),
        auth: z.object({
          username: z.string().describe('The username for the container image'),
          password: z.string().describe('The password for the container image'),
        }).optional().describe('Authentication credentials for the container image'),
      }).describe('Container image specification for the sandbox,'),
      timeout: z.number().optional().describe('Sandbox timeout in seconds (default: 600)'),
      env: z.record(z.string()).optional().describe('Environment variables as key-value pairs'),
      cpu: z.string().optional().describe('CPU resource limit (e.g., "1", "0.5")'),
      memory: z.string().optional().describe('Memory resource limit (e.g., "2Gi", "512Mi")'),
      metadata: z.record(z.string()).optional().describe('Custom metadata tags'),
      entrypoint: z.array(z.string()).optional().describe('Container entrypoint command'),
    },
    async (params) => {
      try {
        const sandbox = await client.createSandbox({
          image: params.image,
          timeout: params.timeout,
          env: params.env,
          resource: params.cpu || params.memory
            ? { cpu: params.cpu, memory: params.memory }
            : undefined,
          metadata: params.metadata,
          entrypoint: params.entrypoint,
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `Sandbox created successfully`,
                  sandbox: {
                    id: sandbox.id,
                    state: sandbox.status?.state,
                    image: sandbox.image?.uri,
                    created_at: sandbox.createdAt,
                    expires_at: sandbox.expiresAt,
                  },
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: false,
                  error: error instanceof Error ? error.message : 'Unknown error',
                },
                null,
                2
              ),
            },
          ],
          isError: true,
        };
      }
    }
  );

  // Kill Sandbox
  server.tool(
    'sandbox_kill',
    'Terminate and remove a sandbox instance',
    {
      sandbox_id: z.string().describe('The ID of the sandbox to kill'),
    },
    async (params) => {
      try {
        await client.killSandbox(params.sandbox_id);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `Sandbox ${params.sandbox_id} has been terminated`,
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: false,
                  error: error instanceof Error ? error.message : 'Unknown error',
                },
                null,
                2
              ),
            },
          ],
          isError: true,
        };
      }
    }
  );

  // List Sandboxes
  server.tool(
    'sandbox_list',
    'List all sandbox instances, optionally filtered by state',
    {
      state: z
        .enum(['Pending', 'Running', 'Paused', 'Stopped', 'Error', 'Terminated'])
        .optional()
        .describe('Filter sandboxes by state'),
    },
    async (params) => {
      try {
        const sandboxes = await client.listSandboxes(
          params.state as SandboxState | undefined
        );

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  count: sandboxes.length,
                  sandboxes: sandboxes.map((s) => ({
                    id: s.id,
                    state: s.status?.state,
                    image: s.image?.uri,
                    created_at: s.createdAt,
                    expires_at: s.expiresAt,
                  })),
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: false,
                  error: error instanceof Error ? error.message : 'Unknown error',
                },
                null,
                2
              ),
            },
          ],
          isError: true,
        };
      }
    }
  );

  // Get Sandbox Info
  server.tool(
    'sandbox_info',
    'Get detailed information about a specific sandbox',
    {
      sandbox_id: z.string().describe('The ID of the sandbox'),
    },
    async (params) => {
      try {
        const sandbox = await client.getSandbox(params.sandbox_id);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  sandbox: {
                    id: sandbox.id,
                    state: sandbox.status?.state,
                    image: sandbox.image?.uri,
                    created_at: sandbox.createdAt,
                    expires_at: sandbox.expiresAt,
                    metadata: sandbox.metadata,
                  },
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: false,
                  error: error instanceof Error ? error.message : 'Unknown error',
                },
                null,
                2
              ),
            },
          ],
          isError: true,
        };
      }
    }
  );
}
