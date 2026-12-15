import { Router } from 'express';
import { createRateLimiter } from '../../lib/rate-limit.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { noInput } from '../../schemas/fields.js';
import {
  getPassedDeadline,
  recordSnapshots,
} from '../../services/repo-snapshot.js';
import type { AdminResponse } from '../admin.js';

// Each run sends one GitHub request per team, from a budget all admins share.
const limitSnapshots = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: () => 'snapshot',
});

export const adminSnapshot = Router();

adminSnapshot.post(
  '/',
  requireNoBody,
  limitSnapshots,
  async (req, res: AdminResponse) => {
    noInput.parse(req.query);
    const deadline = await getPassedDeadline();
    const snapshot = await recordSnapshots(deadline, res.locals.adminId);
    return res.json({ snapshot });
  },
);
