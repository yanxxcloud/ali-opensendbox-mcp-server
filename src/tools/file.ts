/**
 * File Operations MCP Tools
 */

import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { OpenSandboxClient } from '../client/opensandbox.js';

/**
 * Register file operation tools to the MCP server
 */
export function registerFileTools(
  server: McpServer,
  client: OpenSandboxClient
): void {
  // Read File
  server.tool(
    'file_read',
    'Read the contents of a file from a sandbox',
    {
      sandbox_id: z.string().describe('The ID of the sandbox'),
      path: z.string().describe('Absolute path to the file to read'),
    },
    async (params) => {
      try {
        const content = await client.readFile(params.sandbox_id, params.path);

        return {
          content: [
            {
              type: 'text',
              text: content,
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

  // Write File
  server.tool(
    'file_write',
    'Write content to a file in a sandbox (creates or overwrites)',
    {
      sandbox_id: z.string().describe('The ID of the sandbox'),
      path: z.string().describe('Absolute path to the file to write'),
      content: z.string().describe('Content to write to the file'),
      mode: z.number().optional().describe('File permission mode (e.g., 644, 755)'),
    },
    async (params) => {
      try {
        await client.writeFiles(params.sandbox_id, [
          {
            path: params.path,
            data: params.content,
            mode: params.mode,
          },
        ]);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `File written successfully: ${params.path}`,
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

  // Write Multiple Files
  server.tool(
    'file_write_batch',
    'Write multiple files to a sandbox in one operation',
    {
      sandbox_id: z.string().describe('The ID of the sandbox'),
      files: z
        .array(
          z.object({
            path: z.string().describe('Absolute path to the file'),
            content: z.string().describe('Content to write'),
            mode: z.number().optional().describe('File permission mode'),
          })
        )
        .describe('Array of files to write'),
    },
    async (params) => {
      try {
        await client.writeFiles(
          params.sandbox_id,
          params.files.map((f) => ({
            path: f.path,
            data: f.content,
            mode: f.mode,
          }))
        );

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `${params.files.length} file(s) written successfully`,
                  paths: params.files.map((f) => f.path),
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

  // List Files
  server.tool(
    'file_list',
    'List files in a directory inside a sandbox',
    {
      sandbox_id: z.string().describe('The ID of the sandbox'),
      path: z.string().describe('Absolute path to the directory to list'),
      pattern: z.string().optional().describe('Optional glob pattern to filter files'),
    },
    async (params) => {
      try {
        const response = await client.listFiles(
          params.sandbox_id,
          params.path,
          params.pattern
        );

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  path: params.path,
                  count: response.files.length,
                  files: response.files.map((f) => ({
                    name: f.name,
                    type: f.type,
                    size: f.size,
                    path: f.path,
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

  // Delete Files
  server.tool(
    'file_delete',
    'Delete one or more files from a sandbox',
    {
      sandbox_id: z.string().describe('The ID of the sandbox'),
      paths: z.array(z.string()).describe('Array of absolute file paths to delete'),
    },
    async (params) => {
      try {
        await client.deleteFiles(params.sandbox_id, params.paths);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `${params.paths.length} file(s) deleted successfully`,
                  deleted_paths: params.paths,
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
