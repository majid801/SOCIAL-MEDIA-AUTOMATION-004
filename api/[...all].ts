/**
 * Vercel serverless function — catch-all entry point.
 *
 * Routes /api/* and /storage/* (via vercel.json rewrites) to this function,
 * which delegates to the shared Express app from server/app.ts. SPA routes are
 * served as static index.html by Vercel (see vercel.json rewrites).
 */
import { app } from '../server/app';

export default app;
