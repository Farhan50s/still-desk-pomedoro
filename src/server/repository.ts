import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { computeLiveTimer, createInitialSnapshot } from '../mcp/engine.ts';
import type { ServerDeskSnapshot } from '../mcp/types.ts';
import { createEmptyDeskData } from '../utils/seedData.ts';
import { DEFAULT_SETTINGS } from '../types/desk.ts';
import { safeEqualString } from './auth.ts';
import { normalizePersistedSnapshot, resolveStoreFilePath } from './store.ts';
import type { AuthDatabase, DeskRepository, SessionRecord, UserRecord } from './types.ts';

const DB_FILENAME = 'stilldesk-db.json';
const LEGACY_STATE_FILENAME = 'stilldesk-state.json';

function createCleanUserSnapshot(): ServerDeskSnapshot {
  return createInitialSnapshot(createEmptyDeskData(DEFAULT_SETTINGS));
}

function createDefaultDatabase(ownerSnapshot?: ServerDeskSnapshot): AuthDatabase {
  return {
    version: 1,
    users: [],
    sessions: [],
    ownerSnapshot: ownerSnapshot ?? createCleanUserSnapshot(),
    userSnapshots: {},
  };
}

function sanitizeDatabase(raw: unknown): AuthDatabase | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const users: UserRecord[] = Array.isArray(obj.users)
    ? obj.users
        .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === 'object'))
        .map((u) => ({
          id: typeof u.id === 'string' ? u.id.slice(0, 80) : '',
          email: typeof u.email === 'string' ? u.email.toLowerCase().slice(0, 160) : '',
          displayName: typeof u.displayName === 'string' ? u.displayName.slice(0, 60) : 'User',
          passwordHash: typeof u.passwordHash === 'string' ? u.passwordHash : '',
          createdAt: typeof u.createdAt === 'string' ? u.createdAt : new Date().toISOString(),
          mcpTokenHash: typeof u.mcpTokenHash === 'string' ? u.mcpTokenHash : null,
          mcpTokenHint: typeof u.mcpTokenHint === 'string' ? u.mcpTokenHint.slice(0, 40) : null,
          mcpTokenCreatedAt:
            typeof u.mcpTokenCreatedAt === 'string' ? u.mcpTokenCreatedAt : null,
        }))
        .filter((u) => u.id && u.email && u.passwordHash)
    : [];

  const sessions: SessionRecord[] = Array.isArray(obj.sessions)
    ? obj.sessions
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s) => ({
          tokenHash: typeof s.tokenHash === 'string' ? s.tokenHash : '',
          userId: typeof s.userId === 'string' ? s.userId : '',
          createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
          expiresAt: typeof s.expiresAt === 'string' ? s.expiresAt : new Date(0).toISOString(),
        }))
        .filter((s) => s.tokenHash && s.userId)
    : [];

  const ownerSnapshot =
    normalizePersistedSnapshot(obj.ownerSnapshot) ?? createCleanUserSnapshot();

  const userSnapshots: Record<string, ServerDeskSnapshot> = {};
  if (obj.userSnapshots && typeof obj.userSnapshots === 'object' && !Array.isArray(obj.userSnapshots)) {
    const rawMap = obj.userSnapshots as Record<string, unknown>;
    for (const user of users) {
      const normalized = normalizePersistedSnapshot(rawMap[user.id]);
      if (normalized) {
        userSnapshots[user.id] = normalized;
      }
    }
  }

  return {
    version: 1,
    users,
    sessions,
    ownerSnapshot,
    userSnapshots,
  };
}

export function createJsonDeskRepository(options?: {
  baseDir?: string;
  filename?: string;
}): DeskRepository {
  const baseDir = path.resolve(options?.baseDir ?? path.resolve(process.cwd(), 'data'));
  const filePath = resolveStoreFilePath(baseDir, options?.filename ?? DB_FILENAME);
  const legacyPath = resolveStoreFilePath(baseDir, LEGACY_STATE_FILENAME);

  const persist = (next: AuthDatabase): void => {
    fs.mkdirSync(baseDir, { recursive: true, mode: 0o700 });
    const tmpName = `${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    const tmpPath = path.resolve(baseDir, tmpName);
    if (!tmpPath.startsWith(baseDir + path.sep)) {
      throw new Error('Temporary repository path escapes base directory.');
    }
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
      });
      fs.renameSync(tmpPath, filePath);
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failures
      }
      throw err;
    }
  };

  const loadDatabase = (): AuthDatabase => {
    if (fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
        const sanitized = sanitizeDatabase(parsed);
        if (sanitized) return sanitized;
      } catch (err) {
        console.warn('Stilldesk repository could not read database; re-initializing:', err);
      }
    }

    // Seamlessly migrate legacy single-user state file into ownerSnapshot if present
    let migratedOwner: ServerDeskSnapshot | undefined;
    if (fs.existsSync(legacyPath)) {
      try {
        const parsedLegacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8')) as unknown;
        migratedOwner = normalizePersistedSnapshot(parsedLegacy) ?? undefined;
      } catch {
        // Ignore unreadable legacy file
      }
    }

    const fresh = createDefaultDatabase(migratedOwner);
    try {
      persist(fresh);
    } catch (err) {
      console.warn('Stilldesk repository could not write initial database:', err);
    }
    return fresh;
  };

  let db: AuthDatabase = loadDatabase();

  const saveSafe = (): void => {
    try {
      persist(db);
    } catch (err) {
      console.warn('Stilldesk repository failed to save:', err);
    }
  };

  const cloneLive = (snap: ServerDeskSnapshot): ServerDeskSnapshot => ({
    ...snap,
    timer: computeLiveTimer(snap, Date.now()),
  });

  return {
    filePath,

    createUser({ email, displayName, passwordHash, mcpTokenHash, mcpTokenHint, initialSnapshot }) {
      const normalizedEmail = email.toLowerCase().trim();
      const nowIso = new Date().toISOString();
      const user: UserRecord = {
        id: `usr-${crypto.randomUUID()}`,
        email: normalizedEmail,
        displayName,
        passwordHash,
        createdAt: nowIso,
        mcpTokenHash,
        mcpTokenHint,
        mcpTokenCreatedAt: nowIso,
      };
      db.users.push(user);
      db.userSnapshots[user.id] = initialSnapshot ?? createCleanUserSnapshot();
      saveSafe();
      return { ...user };
    },

    findUserByEmail(email) {
      const target = email.toLowerCase().trim();
      const found = db.users.find((u) => u.email === target);
      return found ? { ...found } : null;
    },

    findUserById(id) {
      const found = db.users.find((u) => u.id === id);
      return found ? { ...found } : null;
    },

    findUserByMcpTokenHash(tokenHash) {
      if (!tokenHash) return null;
      for (const user of db.users) {
        if (user.mcpTokenHash && safeEqualString(user.mcpTokenHash, tokenHash)) {
          return { ...user };
        }
      }
      return null;
    },

    setUserMcpToken(userId, tokenHash, tokenHint) {
      const user = db.users.find((u) => u.id === userId);
      if (!user) return null;
      user.mcpTokenHash = tokenHash;
      user.mcpTokenHint = tokenHint;
      user.mcpTokenCreatedAt = new Date().toISOString();
      saveSafe();
      return { ...user };
    },

    createSession(userId, tokenHash, ttlMs) {
      const now = Date.now();
      db.sessions = db.sessions.filter((s) => Date.parse(s.expiresAt) > now);
      const session: SessionRecord = {
        tokenHash,
        userId,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + ttlMs).toISOString(),
      };
      db.sessions.push(session);
      saveSafe();
      return { ...session };
    },

    findSessionByTokenHash(tokenHash, nowMs = Date.now()) {
      if (!tokenHash) return null;
      for (const session of db.sessions) {
        if (
          safeEqualString(session.tokenHash, tokenHash) &&
          Date.parse(session.expiresAt) > nowMs
        ) {
          return { ...session };
        }
      }
      return null;
    },

    deleteSessionByTokenHash(tokenHash) {
      const before = db.sessions.length;
      db.sessions = db.sessions.filter((s) => !safeEqualString(s.tokenHash, tokenHash));
      if (db.sessions.length !== before) {
        saveSafe();
      }
    },

    purgeExpiredSessions(nowMs = Date.now()) {
      const before = db.sessions.length;
      db.sessions = db.sessions.filter((s) => Date.parse(s.expiresAt) > nowMs);
      if (db.sessions.length !== before) {
        saveSafe();
      }
    },

    getUserSnapshot(userId) {
      if (!db.userSnapshots[userId]) {
        db.userSnapshots[userId] = createCleanUserSnapshot();
        saveSafe();
      }
      return cloneLive(db.userSnapshots[userId]);
    },

    saveUserSnapshot(userId, snapshot) {
      db.userSnapshots[userId] = snapshot;
      saveSafe();
    },

    getOwnerSnapshot() {
      return cloneLive(db.ownerSnapshot);
    },

    saveOwnerSnapshot(snapshot) {
      db.ownerSnapshot = snapshot;
      saveSafe();
    },
  };
}
