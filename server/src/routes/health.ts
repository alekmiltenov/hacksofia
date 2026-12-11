import { Router } from 'express';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';

export const health = Router();

health.get('/health', async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    throw new AppError(
      503,
      'database_unavailable',
      'The database is temporarily unavailable.',
    );
  }

  res.json({ status: 'ok' });
});
