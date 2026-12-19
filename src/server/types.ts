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

/**
 * Clean repository abstraction so persistence can be swapped from JSON file
 * storage to PostgreSQL / Supabase without changing Express or MCP routes.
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
