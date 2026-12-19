import path from 'node:path';
import { createPostgresDeskRepository } from './postgresRepository.ts';
import { createJsonDeskRepository } from './repository.ts';
import type { AsyncDeskRepository, DeskRepository, RepositoryHealth } from './types.ts';

/**
 * Wraps the local JSON file repository in the unified async repository contract
 * so local development, AI Studio Preview, and unit tests work with zero changes.
 */
export function wrapJsonRepository(repo: DeskRepository): AsyncDeskRepository {
  return {
    backend: 'json',
    async init() {
      // File store initializes automatically in createJsonDeskRepository
    },
    async ping(): Promise<RepositoryHealth> {
      const start = Date.now();
      return {
        ok: true,
        backend: 'json',
        latencyMs: Math.max(0, Date.now() - start),
      };
    },
    async close() {
      // No persistent sockets to close
    },
    async createUser(input) {
      return repo.createUser(input);
    },
    async findUserByEmail(email) {
      return repo.findUserByEmail(email);
    },
    async findUserById(id) {
      return repo.findUserById(id);
    },
    async findUserByMcpTokenHash(tokenHash) {
      return repo.findUserByMcpTokenHash(tokenHash);
    },
    async setUserMcpToken(userId, tokenHash, tokenHint) {
      return repo.setUserMcpToken(userId, tokenHash, tokenHint);
    },
    async createSession(userId, tokenHash, ttlMs) {
      return repo.createSession(userId, tokenHash, ttlMs);
    },
    async findSessionByTokenHash(tokenHash, nowMs) {
      return repo.findSessionByTokenHash(tokenHash, nowMs);
    },
    async deleteSessionByTokenHash(tokenHash) {
      repo.deleteSessionByTokenHash(tokenHash);
    },
    async purgeExpiredSessions(nowMs) {
      repo.purgeExpiredSessions(nowMs);
    },
    async getUserSnapshot(userId) {
      return repo.getUserSnapshot(userId);
    },
    async saveUserSnapshot(userId, snapshot) {
      repo.saveUserSnapshot(userId, snapshot);
    },
    async getOwnerSnapshot() {
      return repo.getOwnerSnapshot();
    },
    async saveOwnerSnapshot(snapshot) {
      repo.saveOwnerSnapshot(snapshot);
    },
  };
}

/**
 * Selects PostgreSQL when DATABASE_URL is configured; otherwise falls back to
 * data/stilldesk-db.json with a clear startup warning.
 */
export async function createDeskRepositoryAdapter(options?: {
  databaseUrl?: string;
  baseDir?: string;
  silent?: boolean;
}): Promise<AsyncDeskRepository> {
  const dbUrl = (options?.databaseUrl ?? process.env.DATABASE_URL ?? '').trim();

  if (dbUrl) {
    const pgRepo = createPostgresDeskRepository({ connectionString: dbUrl });
    await pgRepo.init();
    if (!options?.silent) {
      console.log('Stilldesk storage: connected to PostgreSQL (schema verified).');
    }
    return pgRepo;
  }

  const baseDir = options?.baseDir ?? path.resolve(process.cwd(), 'data');
  const jsonRepo = createJsonDeskRepository({ baseDir });
  if (!options?.silent) {
    console.warn(
      '[Stilldesk] WARNING: DATABASE_URL is not set. Running in local JSON file fallback mode (data/stilldesk-db.json). Set DATABASE_URL to a PostgreSQL instance before deploying for multi-user cloud accounts.',
    );
  }
  return wrapJsonRepository(jsonRepo);
}
