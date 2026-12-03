import express, { type NextFunction, type Request, type Response } from 'express';
import type { AppContext } from './context';
import { createDb, type Db } from './db';
import { loadLenders } from './lenders';
import { merchantRoutes } from './routes/merchant';
import { patientRoutes } from './routes/patient';
import { seed } from './seed';

export interface CreateAppOptions {
  /** Fill the database with the demo data set (default true). */
  seed?: boolean;
  /** Override the clock, e.g. in tests. */
  now?: () => Date;
}

function resetData(db: Db, now: Date): void {
  for (const table of ['refunds', 'offers', 'decisions', 'applications', 'staff', 'locations', 'lenders']) {
    db.run(`DELETE FROM ${table}`);
  }
  db.run(`DELETE FROM sqlite_sequence`);
  seed(db, now);
}

export async function createApp(options: CreateAppOptions = {}) {
  const db = await createDb();
  const now = options.now ?? (() => new Date());
  if (options.seed !== false) seed(db, now());
  const ctx: AppContext = { db, lenders: loadLenders(db), now };

  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/apply', patientRoutes(ctx));
  app.use('/api/merchant', merchantRoutes(ctx));
  app.post('/api/admin/reset', (_req, res) => {
    resetData(db, now());
    ctx.lenders = loadLenders(db);
    res.json({ ok: true });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
  });

  return { app, ctx };
}
