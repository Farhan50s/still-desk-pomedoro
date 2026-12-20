import crypto from 'node:crypto';
import pg from 'pg';
import { computeLiveTimer, createInitialSnapshot } from '../mcp/engine.ts';
import type { ServerDeskSnapshot } from '../mcp/types.ts';
import { DEFAULT_SETTINGS } from '../types/desk.ts';
import { createEmptyDeskData } from '../utils/seedData.ts';
import { normalizePersistedSnapshot } from './store.ts';
import type {
  AsyncDeskRepository,
  RepositoryHealth,
  SessionRecord,
  UserRecord,
} from './types.ts';

const { Pool } = pg;
const OWNER_SCOPE_ID = '__owner__';

export interface QueryResultLike<Row = Record<string, unknown>> {
  rows: Row[];
  rowCount?: number | null;
}

export interface QueryablePool {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResultLike<Row>>;
  end(): Promise<void>;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`,
  `CREATE TABLE IF NOT EXISTS mcp_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hint TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_mcp_tokens_user_id ON mcp_tokens(user_id)`,
  `CREATE TABLE IF NOT EXISTS desks (
    scope_id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    snapshot JSONB NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_desks_user_id ON desks(user_id)`,
];

function createCleanUserSnapshot(): ServerDeskSnapshot {
  return createInitialSnapshot(createEmptyDeskData(DEFAULT_SETTINGS));
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return new Date(val).toISOString();
  }
  return new Date().toISOString();
}

function shouldUseSsl(connectionString: string): boolean {
  const mode = (process.env.PGSSLMODE ?? '').trim().toLowerCase();
  if (mode === 'disable') return false;
  if (mode === 'require' || mode === 'verify-full' || mode === 'verify-ca') return true;
  if (/sslmode=disable/i.test(connectionString)) return false;
  if (/sslmode=(require|verify-full|verify-ca)/i.test(connectionString)) return true;
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    return !isLocal;
  } catch {
    return process.env.NODE_ENV === 'production';
  }
}

/**
 * Removes sslmode / sslrootcert / sslcert / sslkey query parameters so node-postgres
 * does not silently overwrite our explicit `ssl` Pool configuration object.
 */
export function stripSslModeParam(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    parsed.searchParams.delete('sslmode');
    parsed.searchParams.delete('sslrootcert');
    parsed.searchParams.delete('sslcert');
    parsed.searchParams.delete('sslkey');
    return parsed.toString();
  } catch {
    return connectionString.replace(/([?&])sslmode=[^&]*&?/gi, '$1').replace(/[?&]$/, '');
  }
}

export function buildPgSslConfig(
  connectionString: string,
  sslRejectUnauthorizedOverride?: boolean,
): { ca?: string; rejectUnauthorized: boolean } | undefined {
  if (!shouldUseSsl(connectionString)) return undefined;

  const customCa = (process.env.PG_CA_CERT ?? '').trim();
  if (customCa) {
    return {
      ca: customCa.replace(/\\n/g, '\n'),
      rejectUnauthorized: true,
    };
  }

  if (sslRejectUnauthorizedOverride !== undefined) {
    return { rejectUnauthorized: sslRejectUnauthorizedOverride };
  }

  const envSetting = (process.env.PG_SSL_REJECT_UNAUTHORIZED ?? '').trim().toLowerCase();
  if (envSetting === 'false' || envSetting === '0') {
    return { rejectUnauthorized: false };
  }

  return { rejectUnauthorized: true };
}

export function isSelfSignedCertError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code ?? '').toUpperCase();
  const message = String((err as { message?: unknown }).message ?? '').toLowerCase();
  if (
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY'
  ) {
    return true;
  }
  return (
    message.includes('self-signed certificate') ||
    message.includes('self signed certificate') ||
    message.includes('unable to verify the first certificate') ||
    message.includes('unable to get local issuer certificate')
  );
}

function mapUserRow(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email).toLowerCase(),
    displayName: String(row.display_name),
    passwordHash: String(row.password_hash),
    createdAt: toIsoString(row.created_at),
    mcpTokenHash: row.mcp_token_hash ? String(row.mcp_token_hash) : null,
    mcpTokenHint: row.mcp_token_hint ? String(row.mcp_token_hint) : null,
    mcpTokenCreatedAt: row.mcp_token_created_at ? toIsoString(row.mcp_token_created_at) : null,
  };
}

function mapSessionRow(row: Record<string, unknown>): SessionRecord {
  return {
    tokenHash: String(row.token_hash),
    userId: String(row.user_id),
    createdAt: toIsoString(row.created_at),
    expiresAt: toIsoString(row.expires_at),
  };
}

function cloneLiveSnapshot(snapshot: ServerDeskSnapshot): ServerDeskSnapshot {
  return {
    ...snapshot,
    timer: computeLiveTimer(snapshot, Date.now()),
  };
}

/**
 * PostgreSQL-backed persistent repository adapter (compatible with Neon, Supabase,
 * Railway, Cloud SQL, or any standard DATABASE_URL PostgreSQL instance).
 */
export function createPostgresDeskRepository(options: {
  connectionString?: string;
  sslRejectUnauthorized?: boolean;
  pool?: QueryablePool;
}): AsyncDeskRepository {
  let pool: QueryablePool;
  if (options.pool) {
    pool = options.pool;
  } else {
    const rawConn = options.connectionString ?? '';
    const ssl = rawConn ? buildPgSslConfig(rawConn, options.sslRejectUnauthorized) : undefined;
    const isServerless = process.env.VERCEL === '1';
    const pgPool = new Pool({
      connectionString: rawConn && ssl ? stripSslModeParam(rawConn) : rawConn,
      ssl,
      max: isServerless ? 3 : 5,
      idleTimeoutMillis: isServerless ? 10_000 : 30_000,
      connectionTimeoutMillis: 8_000,
    });
    // Prevent idle serverless DB disconnects (scale-to-zero) from crashing the Node process
    pgPool.on('error', (err) => {
      console.warn('[Stilldesk] Idle PostgreSQL client error:', err.message);
    });
    pool = pgPool;
  }

  return {
    backend: 'postgres',

    async init(): Promise<void> {
      for (const stmt of SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
      // Ensure owner fallback desk row exists without overwriting existing state
      const initialOwner = createCleanUserSnapshot();
      await pool.query(
        `INSERT INTO desks (scope_id, user_id, snapshot, revision, updated_at)
         VALUES ($1, NULL, $2::jsonb, $3, $4)
         ON CONFLICT (scope_id) DO NOTHING`,
        [OWNER_SCOPE_ID, JSON.stringify(initialOwner), initialOwner.revision, initialOwner.updatedAt],
      );
    },

    async ping(): Promise<RepositoryHealth> {
      const start = Date.now();
      try {
        await pool.query('SELECT 1');
        return {
          ok: true,
          backend: 'postgres',
          latencyMs: Math.max(0, Date.now() - start),
        };
      } catch (err) {
        return {
          ok: false,
          backend: 'postgres',
          latencyMs: Math.max(0, Date.now() - start),
          error: err instanceof Error ? err.message : 'Database connection error',
        };
      }
    },

    async close(): Promise<void> {
      await pool.end();
    },

    async createUser({ email, displayName, passwordHash, mcpTokenHash, mcpTokenHint, initialSnapshot }) {
      const userId = `usr-${crypto.randomUUID()}`;
      const normalizedEmail = email.toLowerCase().trim();
      const nowIso = new Date().toISOString();
      const snapshot = initialSnapshot ?? createCleanUserSnapshot();

      await pool.query('BEGIN');
      try {
        await pool.query(
          `INSERT INTO users (id, email, display_name, password_hash, created_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [userId, normalizedEmail, displayName, passwordHash, nowIso],
        );
        await pool.query(
          `INSERT INTO mcp_tokens (token_hash, user_id, token_hint, created_at)
           VALUES ($1, $2, $3, $4)`,
          [mcpTokenHash, userId, mcpTokenHint, nowIso],
        );
        await pool.query(
          `INSERT INTO desks (scope_id, user_id, snapshot, revision, updated_at)
           VALUES ($1, $2, $3::jsonb, $4, $5)`,
          [userId, userId, JSON.stringify(snapshot), snapshot.revision, snapshot.updatedAt],
        );
        await pool.query('COMMIT');
      } catch (err) {
        await pool.query('ROLLBACK').catch(() => {});
        throw err;
      }

      return {
        id: userId,
        email: normalizedEmail,
        displayName,
        passwordHash,
        createdAt: nowIso,
        mcpTokenHash,
        mcpTokenHint,
        mcpTokenCreatedAt: nowIso,
      };
    },

    async findUserByEmail(email) {
      const target = email.toLowerCase().trim();
      const res = await pool.query(
        `SELECT u.id, u.email, u.display_name, u.password_hash, u.created_at,
                t.token_hash AS mcp_token_hash, t.token_hint AS mcp_token_hint, t.created_at AS mcp_token_created_at
         FROM users u
         LEFT JOIN mcp_tokens t ON t.user_id = u.id
         WHERE u.email = $1
         LIMIT 1`,
        [target],
      );
      return res.rows[0] ? mapUserRow(res.rows[0]) : null;
    },

    async findUserById(id) {
      const res = await pool.query(
        `SELECT u.id, u.email, u.display_name, u.password_hash, u.created_at,
                t.token_hash AS mcp_token_hash, t.token_hint AS mcp_token_hint, t.created_at AS mcp_token_created_at
         FROM users u
         LEFT JOIN mcp_tokens t ON t.user_id = u.id
         WHERE u.id = $1
         LIMIT 1`,
        [id],
      );
      return res.rows[0] ? mapUserRow(res.rows[0]) : null;
    },

    async findUserByMcpTokenHash(tokenHash) {
      if (!tokenHash) return null;
      const res = await pool.query(
        `SELECT u.id, u.email, u.display_name, u.password_hash, u.created_at,
                t.token_hash AS mcp_token_hash, t.token_hint AS mcp_token_hint, t.created_at AS mcp_token_created_at
         FROM mcp_tokens t
         INNER JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = $1
         LIMIT 1`,
        [tokenHash],
      );
      return res.rows[0] ? mapUserRow(res.rows[0]) : null;
    },

    async setUserMcpToken(userId, tokenHash, tokenHint) {
      const nowIso = new Date().toISOString();
      const existing = await this.findUserById(userId);
      if (!existing) return null;

      await pool.query(
        `INSERT INTO mcp_tokens (token_hash, user_id, token_hint, created_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id)
         DO UPDATE SET token_hash = EXCLUDED.token_hash,
                       token_hint = EXCLUDED.token_hint,
                       created_at = EXCLUDED.created_at`,
        [tokenHash, userId, tokenHint, nowIso],
      );

      return {
        ...existing,
        mcpTokenHash: tokenHash,
        mcpTokenHint: tokenHint,
        mcpTokenCreatedAt: nowIso,
      };
    },

    async createSession(userId, tokenHash, ttlMs) {
      const now = Date.now();
      const createdAt = new Date(now).toISOString();
      const expiresAt = new Date(now + ttlMs).toISOString();
      await pool.query('DELETE FROM sessions WHERE expires_at <= NOW()');
      await pool.query(
        `INSERT INTO sessions (token_hash, user_id, created_at, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [tokenHash, userId, createdAt, expiresAt],
      );
      return { tokenHash, userId, createdAt, expiresAt };
    },

    async findSessionByTokenHash(tokenHash, nowMs = Date.now()) {
      if (!tokenHash) return null;
      const nowIso = new Date(nowMs).toISOString();
      const res = await pool.query(
        `SELECT token_hash, user_id, created_at, expires_at
         FROM sessions
         WHERE token_hash = $1 AND expires_at > $2
         LIMIT 1`,
        [tokenHash, nowIso],
      );
      return res.rows[0] ? mapSessionRow(res.rows[0]) : null;
    },

    async deleteSessionByTokenHash(tokenHash) {
      if (!tokenHash) return;
      await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
    },

    async purgeExpiredSessions(nowMs = Date.now()) {
      const nowIso = new Date(nowMs).toISOString();
      await pool.query('DELETE FROM sessions WHERE expires_at <= $1', [nowIso]);
    },

    async getUserSnapshot(userId) {
      const res = await pool.query(
        `SELECT snapshot FROM desks WHERE scope_id = $1 AND user_id = $1 LIMIT 1`,
        [userId],
      );
      const raw = res.rows[0]?.snapshot;
      const parsed = normalizePersistedSnapshot(raw);
      if (parsed) return cloneLiveSnapshot(parsed);

      const fresh = createCleanUserSnapshot();
      await pool.query(
        `INSERT INTO desks (scope_id, user_id, snapshot, revision, updated_at)
         VALUES ($1, $2, $3::jsonb, $4, $5)
         ON CONFLICT (scope_id)
         DO UPDATE SET snapshot = EXCLUDED.snapshot,
                       revision = EXCLUDED.revision,
                       updated_at = EXCLUDED.updated_at
         WHERE desks.user_id = $2`,
        [userId, userId, JSON.stringify(fresh), fresh.revision, fresh.updatedAt],
      );
      return cloneLiveSnapshot(fresh);
    },

    async saveUserSnapshot(userId, snapshot) {
      await pool.query(
        `INSERT INTO desks (scope_id, user_id, snapshot, revision, updated_at)
         VALUES ($1, $2, $3::jsonb, $4, $5)
         ON CONFLICT (scope_id)
         DO UPDATE SET snapshot = EXCLUDED.snapshot,
                       revision = EXCLUDED.revision,
                       updated_at = EXCLUDED.updated_at
         WHERE desks.user_id = $2`,
        [userId, userId, JSON.stringify(snapshot), snapshot.revision, snapshot.updatedAt],
      );
    },

    async getOwnerSnapshot() {
      const res = await pool.query(
        `SELECT snapshot FROM desks WHERE scope_id = $1 AND user_id IS NULL LIMIT 1`,
        [OWNER_SCOPE_ID],
      );
      const raw = res.rows[0]?.snapshot;
      const parsed = normalizePersistedSnapshot(raw);
      if (parsed) return cloneLiveSnapshot(parsed);

      const fresh = createCleanUserSnapshot();
      await this.saveOwnerSnapshot(fresh);
      return cloneLiveSnapshot(fresh);
    },

    async saveOwnerSnapshot(snapshot) {
      await pool.query(
        `INSERT INTO desks (scope_id, user_id, snapshot, revision, updated_at)
         VALUES ($1, NULL, $2::jsonb, $3, $4)
         ON CONFLICT (scope_id)
         DO UPDATE SET snapshot = EXCLUDED.snapshot,
                       revision = EXCLUDED.revision,
                       updated_at = EXCLUDED.updated_at
         WHERE desks.user_id IS NULL`,
        [OWNER_SCOPE_ID, JSON.stringify(snapshot), snapshot.revision, snapshot.updatedAt],
      );
    },
  };
}
