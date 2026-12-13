import { Router, type Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';
import { getRole, normalizeEmail } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import {
  adminAdminGrant,
  adminAdminParams,
  adminAdminsQuery,
} from '../../schemas/admin-admins.js';
import { writeAdminLog } from '../../services/admin-log.js';

export const adminAdmins = Router();

adminAdmins.use(
  async (_req, res: Response<unknown, { adminId: string }>, next) => {
    const actor = await db.user.findUnique({
      where: { id: res.locals.adminId },
      select: { email: true, emailVerified: true, role: true },
    });
    if (!actor || getRole(actor) !== 'master_admin') {
      throw new AppError(403, 'forbidden', 'Master admin access is required.');
    }
    next();
  },
);

adminAdmins.get('/', requireNoBody, async (req, res) => {
  adminAdminsQuery.parse(req.query);
  const masterEmail = process.env.MASTER_ADMIN_EMAIL
    ? normalizeEmail(process.env.MASTER_ADMIN_EMAIL)
    : '';
  const users = await db.user.findMany({
    where: masterEmail
      ? {
          OR: [{ role: 'admin' }, { emailVerified: true, email: masterEmail }],
        }
      : { role: 'admin' },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      role: true,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  const admins = users
    .filter((user) => getRole(user) !== 'participant')
    .map(({ id, name, email }) => ({ id, name, email }));

  return res.json({ admins });
});

adminAdmins.post(
  '/',
  async (req, res: Response<unknown, { adminId: string }>) => {
    adminAdminsQuery.parse(req.query);
    const { userId } = adminAdminGrant.parse(req.body);
    const { adminId } = res.locals;

    const admin = await db.$transaction(
      async (tx) => {
        const target = await lockUser(tx, userId);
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
  },
);

adminAdmins.delete(
  '/:userId',
  requireNoBody,
  async (req, res: Response<unknown, { adminId: string }>) => {
    adminAdminsQuery.parse(req.query);
    const { userId } = adminAdminParams.parse(req.params);
    const { adminId } = res.locals;

    await db.$transaction(
      async (tx) => {
        const target = await lockUser(tx, userId);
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

async function lockUser(tx: Prisma.TransactionClient, userId: string) {
  const [locked] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE
  `;
  if (!locked) {
    throw new AppError(404, 'not_found', 'User not found.');
  }
  return tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      role: true,
    },
  });
}
