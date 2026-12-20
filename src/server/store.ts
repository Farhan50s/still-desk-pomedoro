import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeLiveTimer,
  createInitialSnapshot,
  sanitizeDeskSyncPayload,
} from '../mcp/engine.ts';
import type { ServerDeskSnapshot } from '../mcp/types.ts';
import { DEFAULT_SETTINGS } from '../types/desk.ts';
import { createEmptyDeskData } from '../utils/seedData.ts';

const DEFAULT_FILENAME = 'stilldesk-state.json';

export function resolveStoreFilePath(
  baseDir: string = path.resolve(process.cwd(), 'data'),
  filename: string = DEFAULT_FILENAME,
): string {
  const safeBase = path.resolve(baseDir);
  const safeName = path.basename(filename);
  if (!safeName || safeName === '.' || safeName === '..' || !safeName.endsWith('.json')) {
    throw new Error('Invalid store filename.');
  }
  const resolved = path.resolve(safeBase, safeName);
  if (!resolved.startsWith(safeBase + path.sep)) {
    throw new Error('Store path escapes base directory.');
  }
  return resolved;
}

export function normalizePersistedSnapshot(raw: unknown): ServerDeskSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const candidate = raw as Record<string, unknown>;
  const baseline = createInitialSnapshot(createEmptyDeskData(DEFAULT_SETTINGS));
  const sanitized = sanitizeDeskSyncPayload(candidate, baseline);
  if (!sanitized) return null;

  const revision =
    typeof candidate.revision === 'number' &&
    Number.isFinite(candidate.revision) &&
    candidate.revision >= 1
      ? Math.round(candidate.revision)
      : 1;

  const updatedAt =
    typeof candidate.updatedAt === 'string' && !Number.isNaN(Date.parse(candidate.updatedAt))
      ? candidate.updatedAt
      : new Date().toISOString();

  let lastAgentAction: ServerDeskSnapshot['lastAgentAction'] = null;
  if (candidate.lastAgentAction && typeof candidate.lastAgentAction === 'object') {
    const la = candidate.lastAgentAction as Record<string, unknown>;
    if (
      typeof la.tool === 'string' &&
      typeof la.summary === 'string' &&
      typeof la.at === 'string' &&
      !Number.isNaN(Date.parse(la.at))
    ) {
      lastAgentAction = {
        tool: la.tool.slice(0, 80),
        summary: la.summary.slice(0, 240),
        at: la.at,
      };
    }
  }

  const normalized: ServerDeskSnapshot = {
    ...sanitized,
    revision,
    updatedAt,
    lastAgentAction,
  };

  return {
    ...normalized,
    timer: computeLiveTimer(normalized, Date.now()),
  };
}

export interface DeskStateStore {
  readonly filePath: string;
  load: () => ServerDeskSnapshot;
  save: (snapshot: ServerDeskSnapshot) => void;
  exists: () => boolean;
}

export function createJsonDeskStore(options?: {
  baseDir?: string;
  filename?: string;
}): DeskStateStore {
  const filePath = resolveStoreFilePath(options?.baseDir, options?.filename);
  const dirPath = path.dirname(filePath);

  const save = (snapshot: ServerDeskSnapshot): void => {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
    const tmpName = `${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    const tmpPath = path.resolve(dirPath, tmpName);
    if (!tmpPath.startsWith(dirPath + path.sep)) {
      throw new Error('Temporary store path escapes base directory.');
    }
    const serialized = JSON.stringify(snapshot, null, 2);
    try {
      fs.writeFileSync(tmpPath, serialized, { encoding: 'utf8', mode: 0o600 });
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

  const load = (): ServerDeskSnapshot => {
    if (!fs.existsSync(filePath)) {
      const initial = createInitialSnapshot(createEmptyDeskData(DEFAULT_SETTINGS));
      try {
        save(initial);
      } catch (err) {
        console.warn('Stilldesk store could not write initial snapshot:', err);
      }
      return initial;
    }

    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      const normalized = normalizePersistedSnapshot(parsed);
      if (normalized) {
        return normalized;
      }
      console.warn('Stilldesk store contained invalid data; re-initializing.');
    } catch (err) {
      console.warn('Stilldesk store could not read persisted state; re-initializing:', err);
    }

    const fallback = createInitialSnapshot(createEmptyDeskData(DEFAULT_SETTINGS));
    try {
      save(fallback);
    } catch {
      // Continue in-memory if filesystem is read-only
    }
    return fallback;
  };

  return {
    filePath,
    load,
    save,
    exists: () => fs.existsSync(filePath),
  };
}
