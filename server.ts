import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import {
  computeLiveTimer,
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
import { createJsonDeskStore } from './src/server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const deskStore = createJsonDeskStore({ baseDir: path.resolve(__dirname, 'data') });
let state: ServerDeskSnapshot = deskStore.load();

function persistState(next: ServerDeskSnapshot): void {
  state = next;
  try {
    deskStore.save(state);
  } catch (err) {
    console.warn('Stilldesk failed to persist state snapshot:', err);
  }
}

interface SseClient {
  id: string;
  res: Response;
}

const sseClients = new Set<SseClient>();

function broadcastEvent(
  eventName: string,
  payload: Record<string, unknown>,
  excludeClientId?: string,
): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    if (excludeClientId && client.id === excludeClientId) continue;
    try {
      client.res.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function getConfiguredMcpToken(): string {
  return (process.env.MCP_AUTH_TOKEN ?? '').trim();
}

function isAuthorizedForMcp(req: Request): boolean {
  const expected = getConfiguredMcpToken();
  if (!expected) return true;
  const header = req.header('authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) return false;
  const supplied = header.slice(7).trim();
  const a = Buffer.from(supplied, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function buildPublicBaseUrl(req: Request): string {
  const envUrl = (process.env.APP_URL ?? '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = req.protocol || 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getPublicSnapshot(): ServerDeskSnapshot {
  return {
    ...state,
    timer: computeLiveTimer(state, Date.now()),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // Discovery metadata for AI agents & the Stilldesk MCP settings UI (never exposes secrets)
  app.get('/api/mcp/info', (req, res) => {
    const baseUrl = buildPublicBaseUrl(req);
    const authRequired = Boolean(getConfiguredMcpToken());
    res.json({
      server: MCP_SERVER_INFO,
      endpoint: `${baseUrl}/mcp`,
      authRequired,
      connectedClients: sseClients.size,
      toolCount: MCP_TOOLS.length,
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
      resources: MCP_RESOURCES,
      prompts: MCP_PROMPTS,
      lastAgentAction: state.lastAgentAction,
      revision: state.revision,
      persistent: true,
    });
  });

  app.get('/.well-known/mcp.json', (req, res) => {
    const baseUrl = buildPublicBaseUrl(req);
    res.json({
      name: MCP_SERVER_INFO.name,
      version: MCP_SERVER_INFO.version,
      transport: 'streamable-http',
      endpoint: `${baseUrl}/mcp`,
      auth: getConfiguredMcpToken() ? { type: 'bearer' } : { type: 'none' },
      tools: MCP_TOOLS.map((t) => t.name),
      resources: MCP_RESOURCES.map((r) => r.uri),
    });
  });

  // Desk state read/sync endpoints for the React frontend
  app.get('/api/desk', (_req, res) => {
    res.json(getPublicSnapshot());
  });

  app.put('/api/desk', (req, res) => {
    const clientId =
      typeof req.header('x-client-id') === 'string'
        ? req.header('x-client-id')?.slice(0, 64)
        : undefined;
    const sanitized = sanitizeDeskSyncPayload(req.body, state);
    if (!sanitized) {
      res.status(400).json({ error: 'Invalid desk payload.' });
      return;
    }
    persistState(sanitized);
    const pub = getPublicSnapshot();
    broadcastEvent('desk_sync', { snapshot: pub }, clientId);
    res.json({ ok: true, revision: pub.revision, updatedAt: pub.updatedAt });
  });

  // Live SSE event stream for browser tabs
  app.get('/api/events', (req, res) => {
    const clientId =
      typeof req.query.clientId === 'string' && req.query.clientId.trim()
        ? req.query.clientId.trim().slice(0, 64)
        : crypto.randomUUID();

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const client: SseClient = { id: clientId, res };
    sseClients.add(client);

    res.write(
      `event: connected\ndata: ${JSON.stringify({
        clientId,
        snapshot: getPublicSnapshot(),
      })}\n\n`,
    );

    const heartbeat = setInterval(() => {
      try {
        res.write(': keep-alive\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(client);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(client);
    });
  });

  // MCP Streamable HTTP endpoint (JSON-RPC 2.0 single or batch)
  app.options('/mcp', (_req, res) => {
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Session-Id');
    res.status(204).end();
  });

  app.post('/mcp', (req, res) => {
    if (!isAuthorizedForMcp(req)) {
      res.status(401).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32001, message: 'Unauthorized. Provide a valid Bearer MCP_AUTH_TOKEN.' },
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

    const responses: unknown[] = [];
    let anyMutated = false;
    const uiActions: AgentActionEvent[] = [];

    for (const item of requests) {
      const outcome = handleMcpJsonRpc(state, item, Date.now());
      state = outcome.snapshot;
      if (outcome.mutated) anyMutated = true;
      if (outcome.uiAction) uiActions.push(outcome.uiAction);
      if (outcome.response !== null) {
        responses.push(outcome.response);
      }
    }

    if (anyMutated) {
      persistState(state);
    }

    if (anyMutated || uiActions.length > 0) {
      const pub = getPublicSnapshot();
      broadcastEvent('mcp_update', {
        snapshot: pub,
        uiActions,
      });
    }

    if (responses.length === 0) {
      res.status(202).end();
      return;
    }

    res.setHeader('Mcp-Session-Id', req.header('mcp-session-id') || 'stilldesk-default');
    res.json(isBatch ? responses : responses[0]);
  });

  // Optional Streamable HTTP SSE GET listener on /mcp
  app.get('/mcp', (req, res) => {
    if (!isAuthorizedForMcp(req)) {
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
      authRequired: Boolean(getConfiguredMcpToken()),
      tools: MCP_TOOLS.map((t) => t.name),
    });
  });

  app.delete('/mcp', (_req, res) => {
    res.status(204).end();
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Stilldesk server + MCP endpoint ready at http://0.0.0.0:${PORT}/mcp`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Stilldesk server:', err);
  process.exit(1);
});
