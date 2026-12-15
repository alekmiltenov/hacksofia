import { Router } from 'express';
import { Prisma } from '../../generated/prisma/client.js';
import { getRole } from '../../lib/roles.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { noInput, userIdInput } from '../../schemas/fields.js';
import { writeAdminLog } from '../../services/admin-log.js';
import { requireMasterAdmin } from '../../services/require-master-admin.js';
import { lockUser } from '../../services/team-membership.js';
import type { AdminResponse } from '../admin.js';

export const adminAdmins = Router();

adminAdmins.use(async (_req, res: AdminResponse, next) => {
  await requireMasterAdmin(
    db,
    res.locals.adminId,
    'Master admin access is required.',
  );
  next();
});

adminAdmins.get('/', requireNoBody, async (req, res: AdminResponse) => {
  noInput.parse(req.query);
  const admins = await db.user.findMany({
    where: {
      OR: [{ role: 'admin' }, { id: res.locals.adminId }],
    },
    select: {
      id: true,
      name: true,
      email: true,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  return res.json({ admins });
});

adminAdmins.post('/', async (req, res: AdminResponse) => {
  noInput.parse(req.query);
  const { userId } = userIdInput.parse(req.body);
  const { adminId } = res.locals;

  const admin = await db.$transaction(
    async (tx) => {
      const target = await loadLockedUser(tx, userId);
      // Verified master_admin already has admin access via MASTER_ADMIN_EMAIL.
      if (getRole(target) !== 'participant') {
        return { id: target.id, name: target.name, email: target.email };
      }
      const updated = await tx.user.update({
        where: { id: userId },
        data: { role: 'admin' },
        select: { id: true, name: true, email: true },
      });
      await writeAdminLog(tx, {
        adminId,
        action: 'admin.grant',
        targetType: 'user',
        targetId: userId,
        before: { role: 'participant' },
        after: { role: 'admin' },
      });
      return updated;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );

  return res.json({ admin });
});

adminAdmins.delete(
  '/:userId',
  requireNoBody,
  async (req, res: AdminResponse) => {
    noInput.parse(req.query);
    const { userId } = userIdInput.parse(req.params);
    const { adminId } = res.locals;

    await db.$transaction(
      async (tx) => {
        const target = await loadLockedUser(tx, userId);
        if (getRole(target) === 'master_admin') {
          throw new AppError(
            403,
            'forbidden',
            'The master admin cannot be demoted.',
          );
        }
        if (target.role !== 'admin') {
          return;
        }
        await tx.user.update({
          where: { id: userId },
          data: { role: 'participant' },
        });
        await writeAdminLog(tx, {
          adminId,
          action: 'admin.revoke',
          targetType: 'user',
          targetId: userId,
          before: { role: 'admin' },
          after: { role: 'participant' },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    return res.status(204).end();
  },
);

async function loadLockedUser(tx: Prisma.TransactionClient, userId: string) {
  await lockUser(tx, userId);
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      role: true,
    },
  });
  if (!user) {
    throw new AppError(404, 'not_found', 'User not found.');
  }
  return user;
}
