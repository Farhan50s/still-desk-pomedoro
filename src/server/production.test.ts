import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  formatTokenHint,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  resolveSessionCookiePolicy,
} from './auth.ts';
import {
  buildPgSslConfig,
  createPostgresDeskRepository,
  isSelfSignedCertError,
  stripSslModeParam,
  type QueryablePool,
} from './postgresRepository.ts';
import { createStilldeskApp } from './app.ts';
import { createRateLimiter } from './rateLimit.ts';
import { createDeskRepositoryAdapter } from './repositoryFactory.ts';
import { clearPrivateClientCaches } from '../utils/clientCache.ts';

/**
 * Minimal in-memory PostgreSQL-compatible fake enforcing parameterized query checks,
 * user_id scoping, and table constraints to test the Postgres adapter deterministically.
 */
function createFakePgPool(options?: { failPing?: boolean }): QueryablePool & {
  queries: Array<{ sql: string; values: unknown[] }>;
  closed: boolean;
} {
  const users = new Map<string, Record<string, unknown>>();
  const mcpTokens = new Map<string, Record<string, unknown>>();
  const sessions = new Map<string, Record<string, unknown>>();
  const desks = new Map<string, Record<string, unknown>>();
  const queries: Array<{ sql: string; values: unknown[] }> = [];
  let closed = false;

  const pool: QueryablePool & {
    queries: Array<{ sql: string; values: unknown[] }>;
    closed: boolean;
  } = {
    queries,
    get closed() {
      return closed;
    },
    async query<Row = Record<string, unknown>>(text: string, values: unknown[] = []) {
      const sql = text.replace(/\s+/g, ' ').trim();
      queries.push({ sql, values });

      if (sql === 'SELECT 1') {
        if (options?.failPing) throw new Error('database unreachable');
        return { rows: [{ '?column?': 1 }] as Row[], rowCount: 1 };
      }

      if (
        sql.startsWith('CREATE TABLE') ||
        sql.startsWith('CREATE INDEX') ||
        sql === 'BEGIN' ||
        sql === 'COMMIT' ||
        sql === 'ROLLBACK'
      ) {
        return { rows: [] as Row[], rowCount: 0 };
      }

      if (sql.startsWith('INSERT INTO users')) {
        const [id, email, display_name, password_hash, created_at] = values;
        users.set(String(id), { id, email, display_name, password_hash, created_at });
        return { rows: [] as Row[], rowCount: 1 };
      }

      if (sql.startsWith('INSERT INTO mcp_tokens')) {
        const [token_hash, user_id, token_hint, created_at] = values;
        // Enforce UNIQUE(user_id) upsert behavior
        for (const [k, row] of mcpTokens) {
          if (row.user_id === user_id) mcpTokens.delete(k);
        }
        mcpTokens.set(String(token_hash), { token_hash, user_id, token_hint, created_at });
        return { rows: [] as Row[], rowCount: 1 };
      }

      if (sql.startsWith('INSERT INTO desks')) {
        const scope_id = String(values[0]);
        const isOwner = sql.includes('NULL');
        const user_id = isOwner ? null : String(values[1]);
        const snapshotRaw = isOwner ? values[1] : values[2];
        const snapshot = typeof snapshotRaw === 'string' ? JSON.parse(snapshotRaw) : snapshotRaw;
        if (sql.includes('DO NOTHING') && desks.has(scope_id)) {
          return { rows: [] as Row[], rowCount: 0 };
        }
        const existing = desks.get(scope_id);
        if (existing && !isOwner && existing.user_id !== user_id) {
          return { rows: [] as Row[], rowCount: 0 };
        }
        desks.set(scope_id, { scope_id, user_id, snapshot });
        return { rows: [] as Row[], rowCount: 1 };
      }

      if (sql.startsWith('SELECT u.id') && sql.includes('WHERE u.email = $1')) {
        const email = String(values[0]);
        for (const u of users.values()) {
          if (u.email === email) {
            const tok = [...mcpTokens.values()].find((t) => t.user_id === u.id);
            return {
              rows: [
                {
                  ...u,
                  mcp_token_hash: tok?.token_hash ?? null,
                  mcp_token_hint: tok?.token_hint ?? null,
                  mcp_token_created_at: tok?.created_at ?? null,
                } as Row,
              ],
              rowCount: 1,
            };
          }
        }
        return { rows: [] as Row[], rowCount: 0 };
      }

      if (sql.startsWith('SELECT u.id') && sql.includes('WHERE u.id = $1')) {
        const u = users.get(String(values[0]));
        if (!u) return { rows: [] as Row[], rowCount: 0 };
        const tok = [...mcpTokens.values()].find((t) => t.user_id === u.id);
        return {
          rows: [
            {
              ...u,
              mcp_token_hash: tok?.token_hash ?? null,
              mcp_token_hint: tok?.token_hint ?? null,
              mcp_token_created_at: tok?.created_at ?? null,
            } as Row,
          ],
          rowCount: 1,
        };
      }

      if (sql.startsWith('SELECT u.id') && sql.includes('WHERE t.token_hash = $1')) {
        const tok = mcpTokens.get(String(values[0]));
        if (!tok) return { rows: [] as Row[], rowCount: 0 };
        const u = users.get(String(tok.user_id));
        if (!u) return { rows: [] as Row[], rowCount: 0 };
        return {
          rows: [
            {
              ...u,
              mcp_token_hash: tok.token_hash,
              mcp_token_hint: tok.token_hint,
              mcp_token_created_at: tok.created_at,
            } as Row,
          ],
          rowCount: 1,
        };
      }

      if (sql.startsWith('DELETE FROM sessions WHERE expires_at')) {
        const cutoff = values[0] ? Date.parse(String(values[0])) : Date.now();
        for (const [k, row] of sessions) {
          if (Date.parse(String(row.expires_at)) <= cutoff) sessions.delete(k);
        }
        return { rows: [] as Row[], rowCount: 0 };
      }

      if (sql.startsWith('INSERT INTO sessions')) {
        const [token_hash, user_id, created_at, expires_at] = values;
        sessions.set(String(token_hash), { token_hash, user_id, created_at, expires_at });
        return { rows: [] as Row[], rowCount: 1 };
      }

      if (sql.startsWith('SELECT token_hash, user_id')) {
        const sess = sessions.get(String(values[0]));
        const nowIso = Date.parse(String(values[1]));
        if (!sess || Date.parse(String(sess.expires_at)) <= nowIso) {
          return { rows: [] as Row[], rowCount: 0 };
        }
        return { rows: [sess as Row], rowCount: 1 };
      }

      if (sql.startsWith('DELETE FROM sessions WHERE token_hash = $1')) {
        sessions.delete(String(values[0]));
        return { rows: [] as Row[], rowCount: 1 };
      }

      if (sql.startsWith('SELECT snapshot FROM desks WHERE scope_id = $1 AND user_id = $1')) {
        const row = desks.get(String(values[0]));
        if (!row || row.user_id !== String(values[0])) {
          return { rows: [] as Row[], rowCount: 0 };
        }
        return { rows: [{ snapshot: row.snapshot } as Row], rowCount: 1 };
      }

      if (sql.startsWith('SELECT snapshot FROM desks WHERE scope_id = $1 AND user_id IS NULL')) {
        const row = desks.get(String(values[0]));
        if (!row || row.user_id !== null) return { rows: [] as Row[], rowCount: 0 };
        return { rows: [{ snapshot: row.snapshot } as Row], rowCount: 1 };
      }

      throw new Error(`Unexpected SQL in fake pool: ${sql}`);
    },
    async end() {
      closed = true;
    },
  };

  return pool;
}

test('postgres repository initializes schema, uses parameterized queries, isolates users, and closes cleanly', async () => {
  const pool = createFakePgPool();
  const repo = createPostgresDeskRepository({ pool });

  await repo.init();
  assert.equal(repo.backend, 'postgres');

  // Verify schema migration creates all required tables & indexes
  const joinedSql = pool.queries.map((q) => q.sql).join('\n');
  assert.match(joinedSql, /CREATE TABLE IF NOT EXISTS users/);
  assert.match(joinedSql, /CREATE TABLE IF NOT EXISTS sessions/);
  assert.match(joinedSql, /CREATE TABLE IF NOT EXISTS mcp_tokens/);
  assert.match(joinedSql, /CREATE TABLE IF NOT EXISTS desks/);
  assert.match(joinedSql, /idx_sessions_user_id/);
  assert.match(joinedSql, /idx_mcp_tokens_user_id/);
  assert.match(joinedSql, /idx_desks_user_id/);

  const tokA = generateOpaqueToken('sd_mcp_');
  const tokB = generateOpaqueToken('sd_mcp_');
  const alice = await repo.createUser({
    email: 'alice@example.com',
    displayName: 'Alice',
    passwordHash: hashPassword('alice-password-99'),
    mcpTokenHash: hashToken(tokA),
    mcpTokenHint: formatTokenHint(tokA),
  });
  const bob = await repo.createUser({
    email: 'bob@example.com',
    displayName: 'Bob',
    passwordHash: hashPassword('bob-password-88'),
    mcpTokenHash: hashToken(tokB),
    mcpTokenHint: formatTokenHint(tokB),
  });

  // Update Alice's desk and confirm strict user isolation
  const aliceDesk = await repo.getUserSnapshot(alice.id);
  aliceDesk.desk.tasks.push({
    id: 'task-a1',
    title: 'Alice confidential task',
    category: 'Study',
    estimatedPomodoros: 2,
    completedPomodoros: 0,
    completed: false,
    priority: false,
    note: '',
    subtasks: [],
    createdAt: new Date().toISOString(),
  });
  await repo.saveUserSnapshot(alice.id, aliceDesk);

  assert.equal((await repo.getUserSnapshot(alice.id)).desk.tasks[0]?.title, 'Alice confidential task');
  assert.equal((await repo.getUserSnapshot(bob.id)).desk.tasks.length, 0);
  assert.equal(
    (await repo.getOwnerSnapshot()).desk.tasks.some((t) => t.title.includes('Alice')),
    false,
  );

  // Rotate Alice's MCP token and ensure old token stops resolving
  const tokA2 = generateOpaqueToken('sd_mcp_');
  await repo.setUserMcpToken(alice.id, hashToken(tokA2), formatTokenHint(tokA2));
  assert.equal(await repo.findUserByMcpTokenHash(hashToken(tokA)), null);
  assert.equal((await repo.findUserByMcpTokenHash(hashToken(tokA2)))?.id, alice.id);

  // Sessions respect expiry & logout revocation
  const sHash = hashToken(generateOpaqueToken('sd_s_'));
  await repo.createSession(alice.id, sHash, 5_000);
  assert.equal((await repo.findSessionByTokenHash(sHash, Date.now()))?.userId, alice.id);
  assert.equal(await repo.findSessionByTokenHash(sHash, Date.now() + 10_000), null);
  await repo.deleteSessionByTokenHash(sHash);
  assert.equal(await repo.findSessionByTokenHash(sHash, Date.now()), null);

  // Ensure no user email or task title was ever interpolated raw into SQL text
  assert.equal(joinedSql.includes('alice@example.com'), false);
  assert.equal(joinedSql.includes('Alice confidential task'), false);

  const health = await repo.ping();
  assert.equal(health.ok, true);
  assert.equal(health.backend, 'postgres');

  await repo.close();
  assert.equal(pool.closed, true);
});

test('postgres health check reports degraded status gracefully when database ping fails', async () => {
  const pool = createFakePgPool({ failPing: true });
  const repo = createPostgresDeskRepository({ pool });
  const health = await repo.ping();
  assert.equal(health.ok, false);
  assert.equal(health.backend, 'postgres');
  assert.match(health.error ?? '', /unreachable/i);
});

test('repository factory falls back to local JSON store when DATABASE_URL is unset', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stilldesk-factory-'));
  try {
    const repo = await createDeskRepositoryAdapter({
      databaseUrl: '',
      baseDir: tmpDir,
      silent: true,
    });
    assert.equal(repo.backend, 'json');
    const health = await repo.ping();
    assert.equal(health.ok, true);
    assert.equal(health.backend, 'json');
    await repo.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sliding-window rate limiter enforces thresholds and resets cleanly', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 3 });
  assert.equal(limiter.check('ip-1', 1000).allowed, true);
  assert.equal(limiter.check('ip-1', 2000).allowed, true);
  assert.equal(limiter.check('ip-1', 3000).allowed, true);
  const blocked = limiter.check('ip-1', 4000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
  // Different client remains unaffected
  assert.equal(limiter.check('ip-2', 4000).allowed, true);
  // Window expiry restores access
  assert.equal(limiter.check('ip-1', 62_000).allowed, true);
});

test('session cookie policy enforces HttpOnly, SameSite=Lax, and Secure in production', () => {
  const prod = resolveSessionCookiePolicy({ isProduction: true, isSecureRequest: false });
  assert.deepEqual(prod, { secure: true, sameSite: 'lax' });
  const prodHeader = buildSessionCookieHeader('stilldesk_session', 'tok123', 3600, prod.secure, prod.sameSite);
  assert.match(prodHeader, /HttpOnly/);
  assert.match(prodHeader, /Secure/);
  assert.match(prodHeader, /SameSite=Lax/);
  assert.doesNotMatch(prodHeader, /SameSite=None/);

  const clearHeader = buildClearSessionCookieHeader('stilldesk_session', prod.secure, prod.sameSite);
  assert.match(clearHeader, /Max-Age=0/);
  assert.match(clearHeader, /HttpOnly/);
  assert.match(clearHeader, /Secure/);
  assert.match(clearHeader, /SameSite=Lax/);

  // HTTPS non-production iframe preview stays compatible
  const preview = resolveSessionCookiePolicy({ isProduction: false, isSecureRequest: true });
  assert.deepEqual(preview, { secure: true, sameSite: 'none' });
  const previewHeader = buildSessionCookieHeader('stilldesk_session', 'tok', 60, preview.secure, preview.sameSite);
  assert.match(previewHeader, /SameSite=None; Partitioned/);
});

test('clearPrivateClientCaches purges runtime caches and cached /api/ entries while preserving static shell', async () => {
  const deletedCaches: string[] = [];
  const deletedRequests: string[] = [];
  const postedMessages: unknown[] = [];

  const staticEntries = [
    new Request('https://stilldesk.app/'),
    new Request('https://stilldesk.app/icon.svg'),
    new Request('https://stilldesk.app/api/desk'),
    new Request('https://stilldesk.app/api/auth/me'),
  ];

  const fakeCaches = {
    async keys() {
      return ['stilldesk-v2-static', 'stilldesk-v2-runtime'];
    },
    async delete(key: string) {
      deletedCaches.push(key);
      return true;
    },
    async open() {
      return {
        async keys() {
          return staticEntries;
        },
        async delete(req: RequestInfo | URL) {
          deletedRequests.push(typeof req === 'string' ? req : req instanceof URL ? req.href : req.url);
          return true;
        },
      } as unknown as Cache;
    },
  };

  await clearPrivateClientCaches({
    cachesApi: fakeCaches,
    swController: { postMessage: (msg) => postedMessages.push(msg) },
  });

  assert.deepEqual(postedMessages, [{ type: 'CLEAR_RUNTIME_CACHES' }]);
  assert.deepEqual(deletedCaches, ['stilldesk-v2-runtime']);
  assert.deepEqual(deletedRequests, [
    'https://stilldesk.app/api/desk',
    'https://stilldesk.app/api/auth/me',
  ]);
});

test('postgres TLS helpers strip conflicting sslmode params and detect self-signed chain errors', () => {
  const cleaned = stripSslModeParam(
    'postgresql://user:pass@aws-0-us-west-1.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true',
  );
  assert.equal(cleaned.includes('sslmode='), false);
  assert.equal(cleaned.includes('pgbouncer=true'), true);

  // Remote hosts default to strict verification unless overridden
  assert.deepEqual(
    buildPgSslConfig('postgresql://user:pass@db.example.com:5432/postgres'),
    { rejectUnauthorized: true },
  );
  assert.deepEqual(
    buildPgSslConfig('postgresql://user:pass@db.example.com:5432/postgres', false),
    { rejectUnauthorized: false },
  );
  assert.equal(
    buildPgSslConfig('postgresql://user:pass@localhost:5432/postgres'),
    undefined,
  );

  assert.equal(
    isSelfSignedCertError(Object.assign(new Error('self-signed certificate in certificate chain'), { code: 'SELF_SIGNED_CERT_IN_CHAIN' })),
    true,
  );
  assert.equal(isSelfSignedCertError(new Error('self-signed certificate in certificate chain')), true);
  assert.equal(isSelfSignedCertError(new Error('unable to verify the first certificate')), true);
  assert.equal(isSelfSignedCertError(new Error('password authentication failed')), false);
});

test('shared createStilldeskApp factory initializes cleanly for Node and Vercel adapters', async () => {
  const pool = createFakePgPool();
  const repo = createPostgresDeskRepository({ pool });
  await repo.init();
  const owner = await repo.getOwnerSnapshot();
  assert.equal(owner.desk.tasks.length, 0);
  assert.equal(owner.desk.sessions.length, 0);
  assert.equal(owner.desk.notes.length, 0);
  assert.equal((owner.desk.tags ?? []).length, 0);
  const instance = await createStilldeskApp({ repo, isProduction: true });
  assert.equal(typeof instance.app, 'function');
  assert.equal(instance.repo.backend, 'postgres');
  await instance.cleanup();
  assert.equal(pool.closed, true);
});

test('clearStoredDeskData removes all current and legacy stilldesk* browser storage keys', async () => {
  const { clearStoredDeskData } = await import('../utils/storage.ts');
  const makeStorage = (initial: Record<string, string>) => {
    const map = new Map(Object.entries(initial));
    return {
      get length() {
        return map.size;
      },
      key(i: number) {
        return [...map.keys()][i] ?? null;
      },
      getItem(k: string) {
        return map.get(k) ?? null;
      },
      setItem(k: string, v: string) {
        map.set(k, v);
      },
      removeItem(k: string) {
        map.delete(k);
      },
      clear() {
        map.clear();
      },
      dump() {
        return Object.fromEntries(map.entries());
      },
    };
  };

  const fakeLocal = makeStorage({
    stilldesk_state_v1: '{"tasks":["leftover"]}',
    stilldesk_timer_v1: '{"isRunning":true}',
    stilldesk_legacy_pref: 'old',
    unrelated_key: 'keep',
  });
  const fakeSession = makeStorage({
    stilldesk_temp_draft: 'draft',
    other_session: 'keep',
  });
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: fakeLocal,
    sessionStorage: fakeSession,
  };
  try {
    clearStoredDeskData();
    assert.deepEqual(fakeLocal.dump(), { unrelated_key: 'keep' });
    assert.deepEqual(fakeSession.dump(), { other_session: 'keep' });
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
