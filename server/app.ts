/**
 * AI Media Studio — Express app factory.
 *
 * Builds the Express app (CORS, JSON, /storage static, /api router, error
 * handler) WITHOUT calling app.listen(). This lets the same app run both as a
 * long-lived Node server (server/index.ts) and as a Vercel serverless function
 * (api/[...all].ts).
 */
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { config } from './config';
import { api } from './routes';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Static: generated media + uploads.
  app.use('/storage', express.static(config.storageDir, { maxAge: '7d' }));

  // API.
  app.use('/api', api);

  // Centralised error handler (no silent failures).
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[server] Unhandled error:', err);
    res.status(err.status || 500).json({ success: false, error: err.message || 'Internal server error' });
  });

  return app;
}

// Singleton app instance reused across requests (serverless-friendly).
export const app = createApp();
