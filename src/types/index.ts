/**
 * OpenSandbox API Types
 */

// ============ Configuration ============

export interface OpenSandboxConfig {
  domain: string;
  apiKey?: string;
  protocol: 'http' | 'https';
  requestTimeout?: number;
}

// ============ Sandbox ============

export interface SandboxResource {
  cpu?: string;
  memory?: string;
}

export interface SandboxImageAuth {
  username: string;
  password: string;
}

export interface SandboxImageSpec {
  uri: string;
  auth?: SandboxImageAuth;
}

export interface CreateSandboxRequest {
  image: SandboxImageSpec;
  timeout?: number; // seconds
  env?: Record<string, string>;
  resource?: SandboxResource;
  metadata?: Record<string, string>;
  entrypoint?: string[];
}

export interface SandboxImage {
  uri: string;
}

export interface SandboxStatus {
  state: string;
  reason?: string;
  message?: string;
  lastTransitionAt?: string;
}

export interface SandboxInfo {
  id: string;
  image: SandboxImage;
  status: SandboxStatus;
  metadata?: Record<string, string>;
  entrypoint?: string[];
  expiresAt?: string;
  createdAt: string;
}

export type SandboxState = 'Pending' | 'Running' | 'Paused' | 'Stopped' | 'Error' | 'Terminated';

export interface Pagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
}

export interface ListSandboxesResponse {
  items: SandboxInfo[];
  pagination?: Pagination;
}

// ============ Command Execution ============

export interface RunCommandRequest {
  command: string;
  cwd?: string;
  timeout?: number; // seconds
  env?: Record<string, string>;
  background?: boolean;
}

export interface CommandLogEntry {
  text: string;
  timestamp?: string;
}

export interface CommandLogs {
  stdout: CommandLogEntry[];
  stderr: CommandLogEntry[];
}

export interface CommandExecution {
  id: string;
  exit_code: number;
  logs: CommandLogs;
  started_at?: string;
  finished_at?: string;
}

// ============ File Operations ============

export interface WriteFileEntry {
  path: string;
  data: string;
  mode?: number;
}

export interface WriteFilesRequest {
  files: WriteFileEntry[];
}

export interface FileInfo {
  path: string;
  name: string;
  type: 'file' | 'directory';
  size?: number;
  mode?: number;
  modified_at?: string;
}

export interface ListFilesResponse {
  files: FileInfo[];
}

export interface ReadFileResponse {
  content: string;
  path: string;
}

export interface DeleteFilesRequest {
  paths: string[];
}

// ============ API Error ============

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export class OpenSandboxError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(message: string, code: string, statusCode: number, details?: Record<string, unknown>) {
    super(message);
    this.name = 'OpenSandboxError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}
