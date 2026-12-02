/**
 * AI Media Studio — local Node entry point.
 *
 * Serves the API (/api), generated media (/storage) and, in production, the
 * built React frontend (dist). Boots the persistent autonomous scheduler.
 *
 * For Vercel serverless deployment, the app is served by api/[...all].ts which
 * imports the shared app from server/app.ts (no app.listen() there).
 */
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config } from './config';
import { app } from './app';
import { scheduler } from './services/scheduler';

// In production, serve the built frontend.
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h' }));
  // SPA fallback: any non-/api, non-/storage route returns index.html.
  app.get(/^(?!\/api|\/storage).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = app.listen(config.port, config.host, () => {
  console.log('==============================================================');
  console.log('  AI Media Studio');
  console.log('==============================================================');
  console.log(`  Listening:  http://${config.host}:${config.port}`);
  console.log(`  Base URL:   ${config.baseUrl}`);
  console.log(`  Timezone:   ${config.defaultTimezone}`);
  console.log(`  Publora:    ${config.publoraMock ? 'MOCK mode (no real publishing)' : (config.publoraApiKey ? 'configured' : 'NOT configured')}`);
  console.log(`  Publish:    ${config.allowPublish ? 'enabled' : 'disabled (draft-only)'}`);
  console.log('--------------------------------------------------------------');
  // Boot the persistent scheduler (re-registers jobs + catch-up sweep).
  scheduler.start();
});

// Graceful shutdown: stop cron tasks cleanly.
function shutdown(signal: string) {
  console.log(`\n[server] ${signal} received, shutting down...`);
  scheduler.stop();
  server.close(() => {
    console.log('[server] Closed.');
    process.exit(0);
  });
  // Force-exit after 10s if something hangs.
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export default app;
