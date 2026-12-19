import type { ServerDeskSnapshot } from '../mcp/types.ts';

export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
  mcpTokenHash: string | null;
  mcpTokenHint: string | null;
  mcpTokenCreatedAt: string | null;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  mcpTokenHint: string | null;
  mcpTokenCreatedAt: string | null;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface AuthDatabase {
  version: number;
  users: UserRecord[];
  sessions: SessionRecord[];
  ownerSnapshot: ServerDeskSnapshot;
  userSnapshots: Record<string, ServerDeskSnapshot>;
}

export type RepositoryBackend = 'postgres' | 'json';

export interface RepositoryHealth {
  ok: boolean;
  backend: RepositoryBackend;
  latencyMs: number;
  error?: string;
}

/**
 * Synchronous local JSON repository contract (used directly by local fallback and unit tests).
 */
export interface DeskRepository {
  readonly filePath: string;
  createUser(input: {
    email: string;
    displayName: string;
    passwordHash: string;
    mcpTokenHash: string;
    mcpTokenHint: string;
    initialSnapshot?: ServerDeskSnapshot;
  }): UserRecord;
  findUserByEmail(email: string): UserRecord | null;
  findUserById(id: string): UserRecord | null;
  findUserByMcpTokenHash(tokenHash: string): UserRecord | null;
  setUserMcpToken(userId: string, tokenHash: string, tokenHint: string): UserRecord | null;

  createSession(userId: string, tokenHash: string, ttlMs: number): SessionRecord;
  findSessionByTokenHash(tokenHash: string, nowMs?: number): SessionRecord | null;
  deleteSessionByTokenHash(tokenHash: string): void;
  purgeExpiredSessions(nowMs?: number): void;

  getUserSnapshot(userId: string): ServerDeskSnapshot;
  saveUserSnapshot(userId: string, snapshot: ServerDeskSnapshot): void;

  getOwnerSnapshot(): ServerDeskSnapshot;
  saveOwnerSnapshot(snapshot: ServerDeskSnapshot): void;
}

/**
 * Unified async repository adapter shared by PostgreSQL and the local JSON fallback.
 */
export interface AsyncDeskRepository {
  readonly backend: RepositoryBackend;
  init(): Promise<void>;
  ping(): Promise<RepositoryHealth>;
  close(): Promise<void>;

  createUser(input: {
    email: string;
    displayName: string;
    passwordHash: string;
    mcpTokenHash: string;
    mcpTokenHint: string;
    initialSnapshot?: ServerDeskSnapshot;
  }): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  findUserByMcpTokenHash(tokenHash: string): Promise<UserRecord | null>;
  setUserMcpToken(userId: string, tokenHash: string, tokenHint: string): Promise<UserRecord | null>;

  createSession(userId: string, tokenHash: string, ttlMs: number): Promise<SessionRecord>;
  findSessionByTokenHash(tokenHash: string, nowMs?: number): Promise<SessionRecord | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  purgeExpiredSessions(nowMs?: number): Promise<void>;

  getUserSnapshot(userId: string): Promise<ServerDeskSnapshot>;
  saveUserSnapshot(userId: string, snapshot: ServerDeskSnapshot): Promise<void>;

  getOwnerSnapshot(): Promise<ServerDeskSnapshot>;
  saveOwnerSnapshot(snapshot: ServerDeskSnapshot): Promise<void>;
}
