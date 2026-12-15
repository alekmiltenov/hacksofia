import { Router, type Response } from 'express';
import type { Prisma, Result } from '../../generated/prisma/client.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { idParams, noInput } from '../../schemas/fields.js';
import {
  resultCreate,
  resultPatch,
  resultsOrder,
} from '../../schemas/results.js';
import { hideText, writeAdminLog } from '../../services/admin-log.js';

export const adminResults = Router();

adminResults.get('/', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const results = await db.result.findMany({
    orderBy: [{ order: 'asc' }, { id: 'asc' }],
  });
  return res.json({ results });
});

adminResults.post(
  '/',
  async (req, res: Response<unknown, { adminId: string }>) => {
    noInput.parse(req.query);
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
        after: { ...created, note: hideText(null, created.note).after },
      });
      return created;
    });
    return res.status(201).json({ result });
  },
);

adminResults.put(
  '/order',
  async (req, res: Response<unknown, { adminId: string }>) => {
    noInput.parse(req.query);
    const { resultIds } = resultsOrder.parse(req.body);
    await db.$transaction(async (tx) => {
      // Blocks other result writes, so the list below is the one being replaced.
      // EXCLUSIVE also waits for the row lock an edit takes first: no deadlock.
      await tx.$executeRaw`LOCK TABLE "Result" IN EXCLUSIVE MODE`;
      const results = await tx.result.findMany({
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
      });
      const isSameList =
        results.length === resultIds.length &&
        results.every((result) => resultIds.includes(result.id));
      if (!isSameList) {
        throw new AppError(
          409,
          'results_changed',
          'The results changed. Load them again.',
        );
      }
      const moved: Result[] = [];
      for (const [index, id] of resultIds.entries()) {
        moved.push(
          await tx.result.update({ where: { id }, data: { order: index + 1 } }),
        );
      }
      await writeAdminLog(tx, {
        adminId: res.locals.adminId,
        action: 'leaderboard.reorder',
        targetType: 'leaderboard',
        targetId: 'results',
        before: { teamIds: results.map((result) => result.teamId) },
        after: { teamIds: moved.map((result) => result.teamId) },
      });
    });
    return res.status(204).end();
  },
);

adminResults.patch(
  '/:id',
  async (req, res: Response<unknown, { adminId: string }>) => {
    noInput.parse(req.query);
    const { id } = idParams.parse(req.params);
    const patch = resultPatch.parse(req.body);
    const result = await db.$transaction(async (tx) => {
      if (patch.teamId !== undefined) {
        await requireTeam(tx, patch.teamId);
      }
      const before = await lockResult(tx, id);
      const after = await tx.result.update({ where: { id }, data: patch });
      const note = hideText(before.note, after.note);
      await writeAdminLog(tx, {
        adminId: res.locals.adminId,
        action: 'result.update',
        targetType: 'result',
        targetId: id,
        before: { ...before, note: note.before },
        after: { ...after, note: note.after },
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
    noInput.parse(req.query);
    const { id } = idParams.parse(req.params);
    await db.$transaction(async (tx) => {
      const before = await lockResult(tx, id);
      await tx.result.delete({ where: { id } });
      await writeAdminLog(tx, {
        adminId: res.locals.adminId,
        action: 'result.delete',
        targetType: 'result',
        targetId: id,
        before: { ...before, note: hideText(before.note, null).before },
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
