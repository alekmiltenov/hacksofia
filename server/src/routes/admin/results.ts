import { Router, type Response } from 'express';
import type { Prisma, Result } from '../../generated/prisma/client.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import {
  resultCreate,
  resultParams,
  resultPatch,
  resultsQuery,
} from '../../schemas/results.js';
import { writeAdminLog } from '../../services/admin-log.js';

export const adminResults = Router();

adminResults.get('/', requireNoBody, async (req, res) => {
  resultsQuery.parse(req.query);
  const results = await db.result.findMany({
    orderBy: [{ order: 'asc' }, { id: 'asc' }],
  });
  return res.json({ results });
});

adminResults.post(
  '/',
  async (req, res: Response<unknown, { adminId: string }>) => {
    resultsQuery.parse(req.query);
    const resultInput = resultCreate.parse(req.body);
    const result = await db.$transaction(async (tx) => {
      await requireTeam(tx, resultInput.teamId);
      const created = await tx.result.create({ data: resultInput });
      await writeAdminLog(tx, {
        adminId: res.locals.adminId,
        action: 'result.create',
        targetType: 'result',
        targetId: created.id,
        before: null,
        after: created,
      });
      return created;
    });
    return res.status(201).json({ result });
  },
);

adminResults.patch(
  '/:id',
  async (req, res: Response<unknown, { adminId: string }>) => {
    resultsQuery.parse(req.query);
    const { id } = resultParams.parse(req.params);
    const patch = resultPatch.parse(req.body);
    const result = await db.$transaction(async (tx) => {
      if (patch.teamId !== undefined) {
        await requireTeam(tx, patch.teamId);
      }
      const before = await lockResult(tx, id);
      const after = await tx.result.update({ where: { id }, data: patch });
      await writeAdminLog(tx, {
        adminId: res.locals.adminId,
        action: 'result.update',
        targetType: 'result',
        targetId: id,
        before,
        after,
      });
      return after;
    });
    return res.json({ result });
  },
);

adminResults.delete(
  '/:id',
  requireNoBody,
  async (req, res: Response<unknown, { adminId: string }>) => {
    resultsQuery.parse(req.query);
    const { id } = resultParams.parse(req.params);
    await db.$transaction(async (tx) => {
      const before = await lockResult(tx, id);
      await tx.result.delete({ where: { id } });
      await writeAdminLog(tx, {
        adminId: res.locals.adminId,
        action: 'result.delete',
        targetType: 'result',
        targetId: id,
        before,
        after: null,
      });
    });
    return res.status(204).end();
  },
);

async function requireTeam(tx: Prisma.TransactionClient, id: string) {
  // Keep the team from being deleted between validation and the result write.
  const [team] = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "Team" WHERE id = ${id} FOR KEY SHARE`;
  if (!team) {
    throw new AppError(400, 'validation_failed', 'The team does not exist.', {
      teamId: 'invalid',
    });
  }
}

async function lockResult(tx: Prisma.TransactionClient, id: string) {
  // Concurrent edits must log the row version they actually replace.
  const [result] = await tx.$queryRaw<
    Result[]
  >`SELECT id, "teamId", place, "awardBg", "awardEn", note, "order"
    FROM "Result" WHERE id = ${id} FOR UPDATE`;
  if (!result) {
    throw new AppError(404, 'not_found', 'This result does not exist.');
  }
  return result;
}
