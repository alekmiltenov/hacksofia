import { Router } from 'express';
import { healthDb } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { noInput } from '../schemas/fields.js';

export const health = Router();

health.get('/health', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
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
