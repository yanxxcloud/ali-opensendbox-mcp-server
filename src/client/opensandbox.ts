/**
 * OpenSandbox HTTP API Client
 */

import {
  OpenSandboxConfig,
  CreateSandboxRequest,
  SandboxInfo,
  ListSandboxesResponse,
  RunCommandRequest,
  CommandExecution,
  WriteFilesRequest,
  ReadFileResponse,
  ListFilesResponse,
  DeleteFilesRequest,
  OpenSandboxError,
  SandboxState,
} from '../types/index.js';

const DEFAULT_TIMEOUT = 30000; // 30 seconds

export class OpenSandboxClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly requestTimeout: number;

  constructor(config: OpenSandboxConfig) {
    this.baseUrl = `${config.protocol}://${config.domain}`;
    this.apiKey = config.apiKey;
    this.requestTimeout = config.requestTimeout ?? DEFAULT_TIMEOUT;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    timeout?: number
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      timeout ?? this.requestTimeout
    );

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorData: { code?: string; message?: string; details?: Record<string, unknown> } = {};
        try {
          const parsed = await response.json() as { code?: string; message?: string; details?: Record<string, unknown> };
          errorData = parsed;
        } catch {
          // Ignore JSON parse error
        }
        throw new OpenSandboxError(
          errorData.message || `HTTP Error: ${response.status}`,
          errorData.code || 'HTTP_ERROR',
          response.status,
          errorData.details
        );
      }

      // Handle empty response
      const text = await response.text();
      if (!text) {
        return {} as T;
      }

      return JSON.parse(text) as T;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof OpenSandboxError) {
        throw error;
      }
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new OpenSandboxError('Request timeout', 'TIMEOUT', 408);
        }
        throw new OpenSandboxError(error.message, 'NETWORK_ERROR', 0);
      }
      throw new OpenSandboxError('Unknown error', 'UNKNOWN_ERROR', 0);
    }
  }

  // ============ Sandbox Management ============

  /**
   * Create a new sandbox
   */
  async createSandbox(params: CreateSandboxRequest): Promise<SandboxInfo> {
    const body: Record<string, unknown> = {
      image: {
        uri: params.image.uri,
        ...(params.image.auth && { auth: params.image.auth }),
      },
      timeout: params.timeout || 600, // Default 10 minutes
      resourceLimits: params.resource || { cpu: '0.5', memory: '500Mi' },
      entrypoint: params.entrypoint || ['sh', '-c', 'sleep infinity'],
    };

    if (params.env) {
      body.env = params.env;
    }

    if (params.metadata) {
      body.metadata = params.metadata;
    }

    return this.request<SandboxInfo>('POST', '/sandboxes', body);
  }

  /**
   * Get sandbox info by ID
   */
  async getSandbox(sandboxId: string): Promise<SandboxInfo> {
    return this.request<SandboxInfo>('GET', `/sandboxes/${sandboxId}`);
  }

  /**
   * List all sandboxes
   */
  async listSandboxes(state?: SandboxState): Promise<SandboxInfo[]> {
    const query = state ? `?state=${state}` : '';
    const response = await this.request<ListSandboxesResponse>(
      'GET',
      `/sandboxes${query}`
    );
    return response.items || [];
  }

  /**
   * Kill (delete) a sandbox
   */
  async killSandbox(sandboxId: string): Promise<void> {
    await this.request<void>('DELETE', `/sandboxes/${sandboxId}`);
  }

  /**
   * Get execd HTTP URL for a sandbox
   * Execd listens on the embedding-proxy-port, not http-port
   */
  private async getExecdUrl(sandboxId: string): Promise<string> {
    const sandbox = await this.getSandbox(sandboxId);
    
    // Execd actually listens on embedding-proxy-port (44772 inside container)
    // which is mapped to a host port
    const embeddingPort = sandbox.metadata?.['opensandbox.io/embedding-proxy-port'];
    if (!embeddingPort) {
      throw new OpenSandboxError(
        'Embedding proxy port not found for sandbox',
        'EMBEDDING_PORT_NOT_FOUND',
        404
      );
    }
    
    // In bridge mode, we need to use the host port directly
    // The embedding-proxy-port is already the host port where execd is accessible
    return `http://127.0.0.1:${embeddingPort}`;
  }

  // ============ Command Execution ============

  /**
   * Run a command in the sandbox
   */
  async runCommand(
    sandboxId: string,
    params: RunCommandRequest
  ): Promise<CommandExecution> {
    const body: Record<string, unknown> = {
      command: params.command,
    };
    
    if (params.cwd) {
      body.cwd = params.cwd;
    }
    
    if (params.env) {
      body.env = params.env;
    }
    
    // background is optional, default false
    if (params.background !== undefined) {
      body.background = params.background;
    }

    // Command execution may take longer
    const timeout = params.timeout
      ? (params.timeout + 10) * 1000
      : this.requestTimeout;

    // Get execd URL for this sandbox
    const execdUrl = await this.getExecdUrl(sandboxId);
    const originalBaseUrl = this.baseUrl;
    
    // Temporarily use execd URL
    (this as any).baseUrl = execdUrl;
    
    try {
      // Command execution uses /command endpoint with JSON body
      // Returns SSE (Server-Sent Events) stream
      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        timeout
      );

      try {
        const response = await fetch(`${execdUrl}/command`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
            ...(this.apiKey ? { 'Authorization': `Bearer ${this.apiKey}` } : {}),
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          throw new OpenSandboxError(
            `Failed to run command: ${response.statusText}`,
            'RUN_COMMAND_ERROR',
            response.status
          );
        }

        // Parse SSE stream
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        const execution: CommandExecution = {
          id: '',
          exit_code: -1,
          logs: { stdout: [], stderr: [] },
        };

        if (!reader) {
          throw new OpenSandboxError('No response body', 'NO_RESPONSE_BODY', 0);
        }

        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.trim()) continue;
            
            // Handle both SSE format (data: {...}) and direct JSON format
            let data = line.trim();
            if (data.startsWith('data:')) {
              data = data.substring(5).trim();
            }
            if (!data) continue;

            try {
              const event = JSON.parse(data);
              
              // Handle different event types
              if (event.type === 'stdout' && event.text !== undefined) {
                execution.logs.stdout.push({ text: String(event.text) });
              } else if (event.type === 'stderr' && event.text !== undefined) {
                execution.logs.stderr.push({ text: String(event.text) });
              } else if (event.type === 'execution_complete' || event.type === 'complete') {
                execution.id = event.execution_id || event.id || event.text || '';
                execution.exit_code = event.exit_code ?? 0;
                if (event.started_at) execution.started_at = event.started_at;
                if (event.finished_at) execution.finished_at = event.finished_at;
              } else if (event.type === 'init' && event.text) {
                // Store execution ID from init event
                execution.id = event.text;
              }
            } catch (e) {
              // Ignore JSON parse errors for malformed events
            }
          }
        }

        // If no completion event was received, assume success
        if (execution.exit_code === -1) {
          execution.exit_code = 0;
        }

        return execution;
      } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof OpenSandboxError) {
          throw error;
        }
        if (error instanceof Error) {
          if (error.name === 'AbortError') {
            throw new OpenSandboxError('Request timeout', 'TIMEOUT', 408);
          }
          throw new OpenSandboxError(error.message, 'NETWORK_ERROR', 0);
        }
        throw new OpenSandboxError('Unknown error', 'UNKNOWN_ERROR', 0);
      }
    } finally {
      (this as any).baseUrl = originalBaseUrl;
    }
  }

  // ============ File Operations ============

  /**
   * Read a file from the sandbox
   */
  async readFile(sandboxId: string, path: string): Promise<string> {
    const execdUrl = await this.getExecdUrl(sandboxId);
    const encodedPath = encodeURIComponent(path);
    const originalBaseUrl = this.baseUrl;
    
    (this as any).baseUrl = execdUrl;
    
    try {
      // Use /files/download endpoint with path as query parameter
      const response = await fetch(`${execdUrl}/files/download?path=${encodedPath}`, {
        method: 'GET',
        headers: this.apiKey ? { 'Authorization': `Bearer ${this.apiKey}` } : {},
        signal: AbortSignal.timeout(this.requestTimeout),
      });

      if (!response.ok) {
        throw new OpenSandboxError(
          `Failed to read file: ${response.statusText}`,
          'READ_FILE_ERROR',
          response.status
        );
      }

      const content = await response.text();
      return content;
    } finally {
      (this as any).baseUrl = originalBaseUrl;
    }
  }

  /**
   * Write files to the sandbox using multipart/form-data
   */
  async writeFiles(
    sandboxId: string,
    files: { path: string; data: string; mode?: number }[]
  ): Promise<void> {
    const execdUrl = await this.getExecdUrl(sandboxId);
    const originalBaseUrl = this.baseUrl;
    
    try {
      // Build multipart form data
      const formData = new FormData();
      
      for (const file of files) {
        // Add metadata part (JSON string with application/json content type)
        const metadata = {
          path: file.path,
          mode: file.mode || 644,
        };
        // Metadata should be sent as application/json
        const metadataBlob = new Blob([JSON.stringify(metadata)], { type: 'application/json' });
        formData.append('metadata', metadataBlob, 'metadata');
        
        // Add file content part
        // For text files, use text/plain with charset
        const blob = new Blob([file.data], { type: 'text/plain; charset=utf-8' });
        // Use the path as filename for the file part
        const filename = file.path.split('/').pop() || 'file';
        formData.append('file', blob, filename);
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        this.requestTimeout
      );

      try {
        const response = await fetch(`${execdUrl}/files/upload`, {
          method: 'POST',
          body: formData,
          headers: this.apiKey ? { 'Authorization': `Bearer ${this.apiKey}` } : {},
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          throw new OpenSandboxError(
            `Failed to write files: ${response.statusText}`,
            'WRITE_FILES_ERROR',
            response.status
          );
        }
      } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof OpenSandboxError) {
          throw error;
        }
        if (error instanceof Error) {
          if (error.name === 'AbortError') {
            throw new OpenSandboxError('Request timeout', 'TIMEOUT', 408);
          }
          throw new OpenSandboxError(error.message, 'NETWORK_ERROR', 0);
        }
        throw new OpenSandboxError('Unknown error', 'UNKNOWN_ERROR', 0);
      }
    } finally {
      (this as any).baseUrl = originalBaseUrl;
    }
  }

  /**
   * List files in a directory
   */
  async listFiles(
    sandboxId: string,
    path: string,
    pattern?: string
  ): Promise<ListFilesResponse> {
    const execdUrl = await this.getExecdUrl(sandboxId);
    const params = new URLSearchParams({ path });
    if (pattern) {
      params.append('pattern', pattern);
    } else {
      params.append('pattern', '**'); // Default pattern
    }
    const originalBaseUrl = this.baseUrl;
    
    (this as any).baseUrl = execdUrl;
    
    try {
      return await this.request<ListFilesResponse>(
        'GET',
        `/files/search?${params.toString()}`
      );
    } finally {
      (this as any).baseUrl = originalBaseUrl;
    }
  }

  /**
   * Delete files from the sandbox
   */
  async deleteFiles(sandboxId: string, paths: string[]): Promise<void> {
    const execdUrl = await this.getExecdUrl(sandboxId);
    const originalBaseUrl = this.baseUrl;
    
    (this as any).baseUrl = execdUrl;
    
    try {
      // Path is passed as query parameter (array)
      const params = new URLSearchParams();
      paths.forEach(path => params.append('path', path));
      
      await this.request<void>(
        'DELETE',
        `/files?${params.toString()}`
      );
    } finally {
      (this as any).baseUrl = originalBaseUrl;
    }
  }
}

/**
 * Create OpenSandbox client from environment variables
 */
export function createClientFromEnv(): OpenSandboxClient {
  const domain = process.env.OPENSANDBOX_DOMAIN || 'localhost:8080';
  const apiKey = process.env.OPENSANDBOX_API_KEY;
  const protocol = (process.env.OPENSANDBOX_PROTOCOL || 'http') as 'http' | 'https';

  return new OpenSandboxClient({
    domain,
    apiKey,
    protocol,
  });
}
