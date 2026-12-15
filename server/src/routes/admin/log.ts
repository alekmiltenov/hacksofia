import { Router } from 'express';
import { db } from '../../lib/db.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { noInput } from '../../schemas/fields.js';
import { requireMasterAdmin } from '../../services/require-master-admin.js';
import type { AdminResponse } from '../admin.js';

export const adminLog = Router();

adminLog.get('/', requireNoBody, async (req, res: AdminResponse) => {
  await requireMasterAdmin(
    db,
    res.locals.adminId,
    'Only the master admin can read the log.',
  );
  noInput.parse(req.query);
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
