import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createStilldeskApp } from './src/server/app.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const { app, repo, cleanup } = await createStilldeskApp({
    port: PORT,
    baseDir: path.resolve(__dirname, 'data'),
    isProduction,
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

    const forceExit = setTimeout(() => {
      console.warn('[Stilldesk] Forced shutdown after timeout.');
      process.exit(1);
    }, 8_000);
    forceExit.unref?.();

    server.close(async () => {
      try {
        await cleanup();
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
