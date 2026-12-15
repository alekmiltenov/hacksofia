import { Router, type Response } from 'express';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { idParams, noInput } from '../../schemas/fields.js';
import { mentorPatch, mentorWrite } from '../../schemas/mentors.js';
import { writeAdminLog } from '../../services/admin-log.js';
import { lockMentor } from '../../services/mentor-lock.js';

export const adminMentors = Router();

adminMentors.get('/', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const mentors = await db.mentor.findMany({
    include: { _count: { select: { teams: true } } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  return res.json({
    mentors: mentors.map(({ _count, ...mentor }) => ({
      ...mentor,
      teamCount: _count.teams,
    })),
  });
});

adminMentors.post(
  '/',
  async (req, res: Response<unknown, { adminId: string }>) => {
    noInput.parse(req.query);
    const input = mentorWrite.parse(req.body);
    const { adminId } = res.locals;
    const mentor = await db.$transaction(async (tx) => {
      const created = await tx.mentor.create({ data: input });
      await writeAdminLog(tx, {
        adminId,
        action: 'mentor.create',
        targetType: 'mentor',
        targetId: created.id,
        before: null,
        after: created,
      });
      return created;
    });
    return res.status(201).json({ mentor });
  },
);

adminMentors.patch(
  '/:id',
  async (req, res: Response<unknown, { adminId: string }>) => {
    noInput.parse(req.query);
    const { id } = idParams.parse(req.params);
    const patch = mentorPatch.parse(req.body);
    const { adminId } = res.locals;
    const mentor = await db.$transaction(
      async (tx) => {
        const previous = await lockMentor(tx, id);
        if (!previous) {
          throw new AppError(404, 'not_found', 'This mentor does not exist.');
        }
        if (
          patch.maxTeams !== undefined &&
          patch.maxTeams < previous.maxTeams
        ) {
          const teamCount = await tx.team.count({ where: { mentorId: id } });
          if (patch.maxTeams < teamCount) {
            throw new AppError(
              409,
              'mentor_full',
              'This mentor has more assigned teams than the requested capacity.',
            );
          }
        }
        const updated = await tx.mentor.update({ where: { id }, data: patch });
        await writeAdminLog(tx, {
          adminId,
          action: 'mentor.update',
          targetType: 'mentor',
          targetId: id,
          before: previous,
          after: updated,
        });
        return updated;
      },
      { isolationLevel: 'ReadCommitted' },
    );
    return res.json({ mentor });
  },
);

adminMentors.delete(
  '/:id',
  requireNoBody,
  async (req, res: Response<unknown, { adminId: string }>) => {
    noInput.parse(req.query);
    const { id } = idParams.parse(req.params);
    const { adminId } = res.locals;
    await db.$transaction(async (tx) => {
      const previous = await lockMentor(tx, id);
      if (!previous) {
        throw new AppError(404, 'not_found', 'This mentor does not exist.');
      }
      // Pre-lock referencing teams in id order to match moveTeamMember and prevent ON DELETE SET NULL deadlocks.
      const teams = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "Team" WHERE "mentorId" = ${id} ORDER BY id COLLATE "C" FOR NO KEY UPDATE`;
      await tx.mentor.delete({ where: { id } });
      await writeAdminLog(tx, {
        adminId,
        action: 'mentor.delete',
        targetType: 'mentor',
        targetId: id,
        before: { ...previous, teamIds: teams.map((team) => team.id) },
        after: null,
      });
    });
    return res.status(204).end();
  },
);
