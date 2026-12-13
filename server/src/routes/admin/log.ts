import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../lib/db.js';
import { requireNoBody } from '../../lib/require-no-body.js';

const logQuery = z.strictObject({});

export const adminLog = Router();

adminLog.get('/', requireNoBody, async (req, res) => {
  logQuery.parse(req.query);
  const entries = await db.adminLog.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
  });
  const adminIds = [...new Set(entries.map(({ adminId }) => adminId))];
  const admins = await db.user.findMany({
    where: { id: { in: adminIds } },
    select: { id: true, name: true },
  });
  const adminNames = new Map(admins.map(({ id, name }) => [id, name]));

  return res.json({
    entries: entries.map((entry) => ({
      ...entry,
      adminName: adminNames.get(entry.adminId) ?? null,
    })),
  });
});
