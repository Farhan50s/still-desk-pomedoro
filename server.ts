import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  computeLiveTimer,
  createInitialSnapshot,
  handleMcpJsonRpc,
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  sanitizeDeskSyncPayload,
} from './src/mcp/engine.ts';
import type {
  AgentActionEvent,
  JsonRpcRequest,
  ServerDeskSnapshot,
} from './src/mcp/types.ts';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  formatTokenHint,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  isRequestCsrfSafe,
  normalizeDisplayName,
  normalizeEmail,
  parseCookies,
  resolveSessionCookiePolicy,
  safeEqualString,
  toPublicUser,
  validatePassword,
  verifyPassword,
} from './src/server/auth.ts';
import { createRateLimiter } from './src/server/rateLimit.ts';
import { createDeskRepositoryAdapter } from './src/server/repositoryFactory.ts';
import type { AsyncDeskRepository, PublicUser } from './src/server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const SESSION_COOKIE_NAME = 'stilldesk_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_MAX_AGE_SEC = Math.floor(SESSION_TTL_MS / 1000);
const OWNER_SCOPE_ID = '__owner__';

interface SseClient {
  id: string;
  userId: string;
  res: Response;
  heartbeat: ReturnType<typeof setInterval>;
}

const sseClients = new Set<SseClient>();

function broadcastToUser(
  userId: string,
  eventName: string,
  payload: Record<string, unknown>,
  excludeClientId?: string,
): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    if (client.userId !== userId) continue;
    if (excludeClientId && client.id === excludeClientId) continue;
    try {
      client.res.write(frame);
    } catch {
      clearInterval(client.heartbeat);
      sseClients.delete(client);
    }
  }
}

function countUserClients(userId: string): number {
  let count = 0;
  for (const client of sseClients) {
    if (client.userId === userId) count += 1;
  }
  return count;
}

function isSecureRequest(req: Request): boolean {
  const xfProto = (req.header('x-forwarded-proto') ?? '').toLowerCase();
  return req.secure || xfProto.includes('https');
}

function getCookiePolicy(req: Request) {
  return resolveSessionCookiePolicy({
    isProduction,
    isSecureRequest: isSecureRequest(req),
    configuredSameSite: process.env.COOKIE_SAMESITE,
  });
}

function getClientKey(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 80);
}

function getConfiguredOwnerMcpToken(): string {
  return (process.env.MCP_AUTH_TOKEN ?? '').trim();
}

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token ? token : null;
}

function toLiveSnapshot(snapshot: ServerDeskSnapshot): ServerDeskSnapshot {
  return {
    ...snapshot,
    timer: computeLiveTimer(snapshot, Date.now()),
  };
}

function buildPublicBaseUrl(req: Request): string {
  const envUrl = (process.env.APP_URL ?? '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = isSecureRequest(req) ? 'https' : req.protocol || 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function asyncRoute(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res, next).catch(next);
  };
}

const authMutationLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25 });
const authReadLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 120 });
const mcpLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 });

function enforceRateLimit(
  limiter: ReturnType<typeof createRateLimiter>,
  key: string,
  res: Response,
  message: string,
): boolean {
  const result = limiter.check(key);
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    res.status(429).json({ error: message });
    return false;
  }
  return true;
}

async function resolveSessionUser(
  repo: AsyncDeskRepository,
  req: Request,
): Promise<PublicUser | null> {
  const cookies = parseCookies(req.header('cookie'));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  const session = await repo.findSessionByTokenHash(hashToken(rawToken));
  if (!session) return null;
  const user = await repo.findUserById(session.userId);
  if (!user) return null;
  return toPublicUser(user);
}

type McpPrincipal =
  | { kind: 'user'; userId: string }
  | { kind: 'owner'; userId: typeof OWNER_SCOPE_ID };

async function resolveMcpPrincipal(
  repo: AsyncDeskRepository,
  req: Request,
): Promise<McpPrincipal | null> {
  const bearer = extractBearerToken(req);
  if (!bearer) return null;

  // 1. Check per-user revocable MCP Bearer token (hashed lookup)
  const matchedUser = await repo.findUserByMcpTokenHash(hashToken(bearer));
  if (matchedUser) {
    return { kind: 'user', userId: matchedUser.id };
  }

  // 2. Optional fallback admin/owner MCP_AUTH_TOKEN
  const ownerToken = getConfiguredOwnerMcpToken();
  if (ownerToken && safeEqualString(bearer, ownerToken)) {
    return { kind: 'owner', userId: OWNER_SCOPE_ID };
  }

  return null;
}

async function getSnapshotForScope(
  repo: AsyncDeskRepository,
  scopeId: string,
): Promise<ServerDeskSnapshot> {
  if (scopeId === OWNER_SCOPE_ID) {
    return repo.getOwnerSnapshot();
  }
  return repo.getUserSnapshot(scopeId);
}

async function saveSnapshotForScope(
  repo: AsyncDeskRepository,
  scopeId: string,
  snapshot: ServerDeskSnapshot,
): Promise<void> {
  if (scopeId === OWNER_SCOPE_ID) {
    await repo.saveOwnerSnapshot(snapshot);
  } else {
    await repo.saveUserSnapshot(scopeId, snapshot);
  }
}

async function startServer(): Promise<void> {
  const repo = await createDeskRepositoryAdapter({
    baseDir: path.resolve(__dirname, 'data'),
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (preserve iframe embedding for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Never allow browsers or shared proxies to cache API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  // Clean JSON parse & payload-size errors
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    if (
      err &&
      typeof err === 'object' &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      res.status(413).json({ error: 'Request payload exceeds 512KB limit.' });
      return;
    }
    next(err);
  });

  // Periodic expired-session cleanup
  const purgeInterval = setInterval(() => {
    repo.purgeExpiredSessions().catch((err) => {
      console.warn('[Stilldesk] Expired session cleanup failed:', err);
    });
  }, 60 * 60 * 1000);
  purgeInterval.unref?.();

  // ---- Health Check (for Cloud Run / Render / load balancer probes) ----
  app.get(
    '/api/health',
    asyncRoute(async (_req, res) => {
      const db = await repo.ping();
      const status = db.ok ? 200 : 503;
      res.status(status).json({
        status: db.ok ? 'ok' : 'degraded',
        backend: db.backend,
        latencyMs: db.latencyMs,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        ...(db.ok ? {} : { error: db.error ?? 'Database unavailable' }),
      });
    }),
  );

  // ---- Authentication & Account Routes ----
  app.get(
    '/api/auth/me',
    asyncRoute(async (req, res) => {
      if (
        !enforceRateLimit(
          authReadLimiter,
          `auth-me:${getClientKey(req)}`,
          res,
          'Too many session checks. Please slow down.',
        )
      ) {
        return;
      }
      const user = await resolveSessionUser(repo, req);
      if (!user) {
        res.json({ authenticated: false, user: null });
        return;
      }
      res.json({ authenticated: true, user });
    }),
  );

  app.post(
    '/api/auth/signup',
    asyncRoute(async (req, res) => {
      if (!isRequestCsrfSafe((n) => req.header(n))) {
        res.status(403).json({ error: 'Cross-site request rejected.' });
        return;
      }
      if (
        !enforceRateLimit(
          authMutationLimiter,
          `auth-mut:${getClientKey(req)}`,
          res,
          'Too many attempts. Please wait a minute and try again.',
        )
      ) {
        return;
      }

      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        res.status(400).json({ error: 'Invalid signup payload.' });
        return;
      }

      const email = normalizeEmail(req.body.email);
      if (!email) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      const pwError = validatePassword(req.body.password);
      if (pwError) {
        res.status(400).json({ error: pwError });
        return;
      }
      if (await repo.findUserByEmail(email)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const displayName = normalizeDisplayName(req.body.displayName, email);
      const passwordHash = hashPassword(req.body.password);
      const personalMcpToken = generateOpaqueToken('sd_mcp_');

      // Optional one-click Guest Mode import on signup
      let initialSnapshot: ServerDeskSnapshot | undefined;
      if (req.body.importGuestDesk && typeof req.body.importGuestDesk === 'object') {
        const sanitized = sanitizeDeskSyncPayload(req.body.importGuestDesk, createInitialSnapshot());
        if (sanitized) {
          initialSnapshot = {
            ...sanitized,
            revision: 1,
            lastAgentAction: null,
          };
        }
      }

      const user = await repo.createUser({
        email,
        displayName,
        passwordHash,
        mcpTokenHash: hashToken(personalMcpToken),
        mcpTokenHint: formatTokenHint(personalMcpToken),
        initialSnapshot,
      });

      const sessionToken = generateOpaqueToken('sd_s_');
      await repo.createSession(user.id, hashToken(sessionToken), SESSION_TTL_MS);
      const cookiePolicy = getCookiePolicy(req);
      res.setHeader(
        'Set-Cookie',
        buildSessionCookieHeader(
          SESSION_COOKIE_NAME,
          sessionToken,
          SESSION_MAX_AGE_SEC,
          cookiePolicy.secure,
          cookiePolicy.sameSite,
        ),
      );

      res.status(201).json({
        user: toPublicUser(user),
        mcpToken: personalMcpToken,
        snapshot: toLiveSnapshot(await repo.getUserSnapshot(user.id)),
      });
    }),
  );

  app.post(
    '/api/auth/login',
    asyncRoute(async (req, res) => {
      if (!isRequestCsrfSafe((n) => req.header(n))) {
        res.status(403).json({ error: 'Cross-site request rejected.' });
        return;
      }
      if (
        !enforceRateLimit(
          authMutationLimiter,
          `auth-mut:${getClientKey(req)}`,
          res,
          'Too many attempts. Please wait a minute and try again.',
        )
      ) {
        return;
      }

      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        res.status(400).json({ error: 'Invalid login payload.' });
        return;
      }

      const email = normalizeEmail(req.body.email);
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const user = await repo.findUserByEmail(email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        res.status(401).json({ error: 'Incorrect email or password.' });
        return;
      }

      const sessionToken = generateOpaqueToken('sd_s_');
      await repo.createSession(user.id, hashToken(sessionToken), SESSION_TTL_MS);
      const cookiePolicy = getCookiePolicy(req);
      res.setHeader(
        'Set-Cookie',
        buildSessionCookieHeader(
          SESSION_COOKIE_NAME,
          sessionToken,
          SESSION_MAX_AGE_SEC,
          cookiePolicy.secure,
          cookiePolicy.sameSite,
        ),
      );

      res.json({
        user: toPublicUser(user),
        snapshot: toLiveSnapshot(await repo.getUserSnapshot(user.id)),
      });
    }),
  );

  app.post(
    '/api/auth/logout',
    asyncRoute(async (req, res) => {
      if (!isRequestCsrfSafe((n) => req.header(n))) {
        res.status(403).json({ error: 'Cross-site request rejected.' });
        return;
      }
      if (
        !enforceRateLimit(
          authMutationLimiter,
          `auth-logout:${getClientKey(req)}`,
          res,
          'Too many requests. Please wait a minute.',
        )
      ) {
        return;
      }
      const cookies = parseCookies(req.header('cookie'));
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (rawToken) {
        await repo.deleteSessionByTokenHash(hashToken(rawToken));
      }
      const cookiePolicy = getCookiePolicy(req);
      res.setHeader(
        'Set-Cookie',
        buildClearSessionCookieHeader(
          SESSION_COOKIE_NAME,
          cookiePolicy.secure,
          cookiePolicy.sameSite,
        ),
      );
      res.json({ ok: true });
    }),
  );

  app.post(
    '/api/auth/mcp-token/regenerate',
    asyncRoute(async (req, res) => {
      if (!isRequestCsrfSafe((n) => req.header(n))) {
        res.status(403).json({ error: 'Cross-site request rejected.' });
        return;
      }
      if (
        !enforceRateLimit(
          authMutationLimiter,
          `auth-mut:${getClientKey(req)}`,
          res,
          'Too many attempts. Please wait a minute and try again.',
        )
      ) {
        return;
      }
      const user = await resolveSessionUser(repo, req);
      if (!user) {
        res.status(401).json({ error: 'Sign in required.' });
        return;
      }
      const newToken = generateOpaqueToken('sd_mcp_');
      const updated = await repo.setUserMcpToken(
        user.id,
        hashToken(newToken),
        formatTokenHint(newToken),
      );
      if (!updated) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json({
        mcpToken: newToken,
        mcpTokenHint: updated.mcpTokenHint,
        mcpTokenCreatedAt: updated.mcpTokenCreatedAt,
      });
    }),
  );

  app.post(
    '/api/auth/import-guest',
    asyncRoute(async (req, res) => {
      if (!isRequestCsrfSafe((n) => req.header(n))) {
        res.status(403).json({ error: 'Cross-site request rejected.' });
        return;
      }
      if (
        !enforceRateLimit(
          authMutationLimiter,
          `auth-mut:${getClientKey(req)}`,
          res,
          'Too many attempts. Please wait a minute and try again.',
        )
      ) {
        return;
      }
      const user = await resolveSessionUser(repo, req);
      if (!user) {
        res.status(401).json({ error: 'Sign in required.' });
        return;
      }
      const current = await repo.getUserSnapshot(user.id);
      const sanitized = sanitizeDeskSyncPayload(req.body, current);
      if (!sanitized) {
        res.status(400).json({ error: 'Invalid guest desk payload.' });
        return;
      }
      await repo.saveUserSnapshot(user.id, sanitized);
      const live = toLiveSnapshot(sanitized);
      broadcastToUser(user.id, 'desk_sync', { snapshot: live });
      res.json({ ok: true, snapshot: live });
    }),
  );

  // ---- Discovery metadata (never exposes secrets or other users' data) ----
  app.get(
    '/api/mcp/info',
    asyncRoute(async (req, res) => {
      const baseUrl = buildPublicBaseUrl(req);
      const user = await resolveSessionUser(repo, req);
      if (user) {
        const snap = await getSnapshotForScope(repo, user.id);
        res.json({
          server: MCP_SERVER_INFO,
          endpoint: `${baseUrl}/mcp`,
          authRequired: true,
          requiresSignIn: false,
          authMode: 'personal-token',
          mcpTokenHint: user.mcpTokenHint,
          mcpTokenCreatedAt: user.mcpTokenCreatedAt,
          connectedClients: countUserClients(user.id),
          toolCount: MCP_TOOLS.length,
          tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
          resources: MCP_RESOURCES,
          prompts: MCP_PROMPTS,
          lastAgentAction: snap.lastAgentAction,
          revision: snap.revision,
          persistent: true,
        });
        return;
      }

      res.json({
        server: MCP_SERVER_INFO,
        endpoint: `${baseUrl}/mcp`,
        authRequired: true,
        requiresSignIn: true,
        authMode: 'personal-token',
        connectedClients: 0,
        toolCount: MCP_TOOLS.length,
        tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
        resources: MCP_RESOURCES,
        prompts: MCP_PROMPTS,
        lastAgentAction: null,
        revision: 0,
        persistent: true,
      });
    }),
  );

  app.get('/.well-known/mcp.json', (req, res) => {
    const baseUrl = buildPublicBaseUrl(req);
    res.json({
      name: MCP_SERVER_INFO.name,
      version: MCP_SERVER_INFO.version,
      transport: 'streamable-http',
      endpoint: `${baseUrl}/mcp`,
      auth: { type: 'bearer' },
      tools: MCP_TOOLS.map((t) => t.name),
      resources: MCP_RESOURCES.map((r) => r.uri),
    });
  });

  // ---- Per-user desk state read/sync endpoints (strictly authenticated) ----
  app.get(
    '/api/desk',
    asyncRoute(async (req, res) => {
      const user = await resolveSessionUser(repo, req);
      if (!user) {
        res.status(401).json({ error: 'Sign in required for server sync. Guest Mode stays local.' });
        return;
      }
      res.json(toLiveSnapshot(await getSnapshotForScope(repo, user.id)));
    }),
  );

  app.put(
    '/api/desk',
    asyncRoute(async (req, res) => {
      if (!isRequestCsrfSafe((n) => req.header(n))) {
        res.status(403).json({ error: 'Cross-site request rejected.' });
        return;
      }
      const user = await resolveSessionUser(repo, req);
      if (!user) {
        res.status(401).json({ error: 'Sign in required for server sync. Guest Mode stays local.' });
        return;
      }
      const clientId =
        typeof req.header('x-client-id') === 'string'
          ? req.header('x-client-id')?.slice(0, 64)
          : undefined;
      const current = await getSnapshotForScope(repo, user.id);
      const sanitized = sanitizeDeskSyncPayload(req.body, current);
      if (!sanitized) {
        res.status(400).json({ error: 'Invalid desk payload.' });
        return;
      }
      await saveSnapshotForScope(repo, user.id, sanitized);
      const pub = toLiveSnapshot(sanitized);
      broadcastToUser(user.id, 'desk_sync', { snapshot: pub }, clientId);
      res.json({ ok: true, revision: pub.revision, updatedAt: pub.updatedAt });
    }),
  );

  // ---- Per-user SSE event stream (strictly isolated by userId) ----
  app.get(
    '/api/events',
    asyncRoute(async (req, res) => {
      const user = await resolveSessionUser(repo, req);
      if (!user) {
        res.status(401).json({ error: 'Sign in required for live sync.' });
        return;
      }

      const clientId =
        typeof req.query.clientId === 'string' && req.query.clientId.trim()
          ? req.query.clientId.trim().slice(0, 64)
          : crypto.randomUUID();

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const heartbeat = setInterval(() => {
        try {
          res.write(': keep-alive\n\n');
        } catch {
          clearInterval(heartbeat);
          sseClients.delete(client);
        }
      }, 25000);

      const client: SseClient = { id: clientId, userId: user.id, res, heartbeat };
      sseClients.add(client);

      const initialSnap = toLiveSnapshot(await getSnapshotForScope(repo, user.id));
      res.write(
        `event: connected\ndata: ${JSON.stringify({
          clientId,
          snapshot: initialSnap,
        })}\n\n`,
      );

      req.on('close', () => {
        clearInterval(heartbeat);
        sseClients.delete(client);
      });
    }),
  );

  // ---- Per-user MCP Streamable HTTP endpoint (JSON-RPC 2.0) ----
  app.options('/mcp', (_req, res) => {
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Session-Id');
    res.status(204).end();
  });

  app.post(
    '/mcp',
    asyncRoute(async (req, res) => {
      if (
        !enforceRateLimit(
          mcpLimiter,
          `mcp:${getClientKey(req)}`,
          res,
          'Too many MCP requests. Please slow down.',
        )
      ) {
        return;
      }

      const principal = await resolveMcpPrincipal(repo, req);
      if (!principal) {
        res.status(401).json({
          jsonrpc: '2.0',
          id: null,
          error: {
            code: -32001,
            message: 'Unauthorized. Provide a valid personal or owner Bearer MCP token.',
          },
        });
        return;
      }

      const body = req.body;
      const isBatch = Array.isArray(body);
      const requests: JsonRpcRequest[] = isBatch ? body : [body];

      if (isBatch && requests.length === 0) {
        res.status(400).json({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32600, message: 'Empty JSON-RPC batch.' },
        });
        return;
      }

      if (requests.length > 32) {
        res.status(400).json({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32600, message: 'Batch size exceeds limit (32).' },
        });
        return;
      }

      let scopedSnapshot = await getSnapshotForScope(repo, principal.userId);
      const responses: unknown[] = [];
      let anyMutated = false;
      const uiActions: AgentActionEvent[] = [];

      for (const item of requests) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          responses.push({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32600, message: 'Invalid JSON-RPC request object.' },
          });
          continue;
        }
        const outcome = handleMcpJsonRpc(scopedSnapshot, item, Date.now());
        scopedSnapshot = outcome.snapshot;
        if (outcome.mutated) anyMutated = true;
        if (outcome.uiAction) uiActions.push(outcome.uiAction);
        if (outcome.response !== null) {
          responses.push(outcome.response);
        }
      }

      if (anyMutated) {
        await saveSnapshotForScope(repo, principal.userId, scopedSnapshot);
      }

      if (anyMutated || uiActions.length > 0) {
        const pub = toLiveSnapshot(scopedSnapshot);
        broadcastToUser(principal.userId, 'mcp_update', {
          snapshot: pub,
          uiActions,
        });
      }

      if (responses.length === 0) {
        res.status(202).end();
        return;
      }

      res.setHeader(
        'Mcp-Session-Id',
        req.header('mcp-session-id') || `stilldesk-${principal.userId.slice(0, 12)}`,
      );
      res.json(isBatch ? responses : responses[0]);
    }),
  );

  app.get(
    '/mcp',
    asyncRoute(async (req, res) => {
      if (
        !enforceRateLimit(
          mcpLimiter,
          `mcp-get:${getClientKey(req)}`,
          res,
          'Too many MCP requests. Please slow down.',
        )
      ) {
        return;
      }
      const principal = await resolveMcpPrincipal(repo, req);
      if (!principal) {
        res.status(401).json({ error: 'Unauthorized.' });
        return;
      }
      const accept = req.header('accept') ?? '';
      if (accept.includes('text/event-stream')) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();
        res.write(`: stilldesk-mcp stream ready\n\n`);
        const timer = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            clearInterval(timer);
          }
        }, 25000);
        req.on('close', () => clearInterval(timer));
        return;
      }
      const baseUrl = buildPublicBaseUrl(req);
      res.json({
        server: MCP_SERVER_INFO,
        transport: 'streamable-http',
        endpoint: `${baseUrl}/mcp`,
        authRequired: true,
        scope: principal.kind,
        tools: MCP_TOOLS.map((t) => t.name),
      });
    }),
  );

  app.delete('/mcp', (_req, res) => {
    res.status(204).end();
  });

  // Final error handler for API/MCP routes (never leak stack traces in responses)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    console.error(`[Stilldesk] Unhandled error on ${req.method} ${req.path}:`, err);
    res.status(500).json({ error: 'Internal server error. Please try again.' });
  });

  // Vite middleware in dev, static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Stilldesk server ready at http://0.0.0.0:${PORT} (storage: ${repo.backend}, env: ${isProduction ? 'production' : 'development'})`,
    );
  });

  // Graceful shutdown for Cloud Run / Render / Docker SIGTERM & SIGINT
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Stilldesk] Received ${signal}, shutting down gracefully...`);
    clearInterval(purgeInterval);

    for (const client of sseClients) {
      clearInterval(client.heartbeat);
      try {
        client.res.end();
      } catch {
        // Ignore socket teardown errors
      }
    }
    sseClients.clear();

    const forceExit = setTimeout(() => {
      console.warn('[Stilldesk] Forced shutdown after timeout.');
      process.exit(1);
    }, 8_000);
    forceExit.unref?.();

    server.close(async () => {
      try {
        await repo.close();
        console.log('[Stilldesk] Database connection closed cleanly.');
      } catch (err) {
        console.warn('[Stilldesk] Error while closing database:', err);
      } finally {
        clearTimeout(forceExit);
        process.exit(0);
      }
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start Stilldesk server:', err);
  process.exit(1);
});
