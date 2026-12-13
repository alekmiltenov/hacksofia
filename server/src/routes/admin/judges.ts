import { Router, type Response } from 'express';
import type { Judge, Prisma } from '../../generated/prisma/client.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import {
  adminJudgesQuery,
  judgeCreate,
  judgeParams,
  judgePatch,
} from '../../schemas/admin-judges.js';
import { writeAdminLog } from '../../services/admin-log.js';

type AdminResponse = Response<unknown, { adminId: string }>;

export const adminJudges = Router();

adminJudges.get('/', requireNoBody, async (req, res) => {
  adminJudgesQuery.parse(req.query);
  const judges = await db.judge.findMany({
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  return res.json({ judges });
});

adminJudges.post('/', async (req, res: AdminResponse) => {
  adminJudgesQuery.parse(req.query);
  const data = judgeCreate.parse(req.body);
  const judge = await db.$transaction(async (tx) => {
    const created = await tx.judge.create({ data });
    await writeAdminLog(tx, {
      adminId: res.locals.adminId,
      action: 'judge.create',
      targetType: 'judge',
      targetId: created.id,
      before: null,
      after: created,
    });
    return created;
  });
  return res.status(201).json({ judge });
});

adminJudges.patch('/:id', async (req, res: AdminResponse) => {
  adminJudgesQuery.parse(req.query);
  const { id } = judgeParams.parse(req.params);
  const patch = judgePatch.parse(req.body);
  const judge = await db.$transaction(async (tx) => {
    const before = await lockJudge(tx, id);
    const updated = await tx.judge.update({ where: { id }, data: patch });
    await writeAdminLog(tx, {
      adminId: res.locals.adminId,
      action: 'judge.update',
      targetType: 'judge',
      targetId: id,
      before,
      after: updated,
    });
    return updated;
  });
  return res.json({ judge });
});

adminJudges.delete('/:id', requireNoBody, async (req, res: AdminResponse) => {
  adminJudgesQuery.parse(req.query);
  const { id } = judgeParams.parse(req.params);
  await db.$transaction(async (tx) => {
    const before = await lockJudge(tx, id);
    await tx.judge.delete({ where: { id } });
    await writeAdminLog(tx, {
      adminId: res.locals.adminId,
      action: 'judge.delete',
      targetType: 'judge',
      targetId: id,
      before,
      after: null,
    });
  });
  return res.status(204).end();
});

// The row lock keeps a concurrent delete from turning an update into a 500.
async function lockJudge(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<Judge> {
  const [judge] = await tx.$queryRaw<Judge[]>`
    SELECT id, name, company, "bioBg", "bioEn", "photoUrl", "isVisible"
    FROM "Judge" WHERE id = ${id} FOR UPDATE`;
  if (!judge) {
    throw new AppError(404, 'not_found', 'Judge not found.');
  }
  return judge;
}
