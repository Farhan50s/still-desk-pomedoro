import type { IncomingMessage, ServerResponse } from 'node:http';
import { createStilldeskApp, type StilldeskServerInstance } from '../src/server/app.ts';

let instancePromise: Promise<StilldeskServerInstance> | null = null;

async function getServerInstance(): Promise<StilldeskServerInstance> {
  if (!instancePromise) {
    instancePromise = createStilldeskApp({
      isProduction: process.env.NODE_ENV !== 'development',
    }).catch((err) => {
      // Allow subsequent cold/warm invocations to retry cleanly after transient DB errors
      instancePromise = null;
      throw err;
    });
  }
  return instancePromise;
}

/**
 * Vercel Serverless Function entry point handling /api/*, /mcp, and /.well-known/mcp.json.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const { app } = await getServerInstance();
    app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  } catch (err) {
    console.error('[Stilldesk Vercel] Handler initialization error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          error: 'Server initialization failed. Check DATABASE_URL and environment variables.',
        }),
      );
    }
  }
}
