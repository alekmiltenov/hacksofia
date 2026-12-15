import { Router } from 'express';
import { z } from 'zod';
import { healthDb } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { requireNoBody } from '../lib/require-no-body.js';

export const health = Router();
const healthQuery = z.strictObject({});

health.get('/health', requireNoBody, async (req, res) => {
  healthQuery.parse(req.query);
  try {
    await healthDb.$queryRaw`SELECT 1`;
  } catch {
    throw new AppError(
      503,
      'database_unavailable',
      'The database is temporarily unavailable.',
    );
  }

  res.json({ status: 'ok' });
});
