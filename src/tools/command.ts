/**
 * Command Execution MCP Tools
 */

import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { OpenSandboxClient } from '../client/opensandbox.js';

/**
 * Register command execution tools to the MCP server
 */
export function registerCommandTools(
  server: McpServer,
  client: OpenSandboxClient
): void {
  // Run Command
  server.tool(
    'command_run',
    'Execute a shell command inside a sandbox',
    {
      sandbox_id: z.string().describe('The ID of the sandbox to run the command in'),
      command: z.string().describe('The shell command to execute'),
      cwd: z.string().optional().describe('Working directory for the command'),
      timeout: z.number().optional().describe('Command execution timeout in seconds (default: 30)'),
      env: z.record(z.string()).optional().describe('Additional environment variables'),
    },
    async (params) => {
      try {
        const execution = await client.runCommand(params.sandbox_id, {
          command: params.command,
          cwd: params.cwd,
          timeout: params.timeout,
          env: params.env,
        });

        // Format stdout and stderr
        const stdout = execution.logs.stdout
          .map((entry) => entry.text)
          .join('');
        const stderr = execution.logs.stderr
          .map((entry) => entry.text)
          .join('');

        const result = {
          success: execution.exit_code === 0,
          exit_code: execution.exit_code,
          stdout: stdout || undefined,
          stderr: stderr || undefined,
          execution_id: execution.id,
        };

        // Build response text
        let responseText = '';
        if (stdout) {
          responseText += `--- STDOUT ---\n${stdout}\n`;
        }
        if (stderr) {
          responseText += `--- STDERR ---\n${stderr}\n`;
        }
        if (!stdout && !stderr) {
          responseText = '(No output)';
        }
        responseText += `\n--- Exit Code: ${execution.exit_code} ---`;

        return {
          content: [
            {
              type: 'text',
              text: responseText,
            },
          ],
          isError: execution.exit_code !== 0,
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
