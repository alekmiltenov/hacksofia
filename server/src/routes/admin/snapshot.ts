import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireNoBody } from '../../lib/require-no-body.js';
import {
  getPassedDeadline,
  recordSnapshots,
} from '../../services/repo-snapshot.js';

const snapshotQuery = z.strictObject({});

export const adminSnapshot = Router();

adminSnapshot.post(
  '/',
  requireNoBody,
  async (req, res: Response<unknown, { adminId: string }>) => {
    snapshotQuery.parse(req.query);
    const deadline = await getPassedDeadline();
    const snapshot = await recordSnapshots(deadline, res.locals.adminId);
    return res.json({ snapshot });
  },
);
