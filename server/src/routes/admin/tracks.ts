import { Router, type Response } from 'express';
import type { Prisma } from '../../generated/prisma/client.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { idParams, noInput } from '../../schemas/fields.js';
import { trackCreate, trackPatch } from '../../schemas/tracks.js';
import { writeAdminLog } from '../../services/admin-log.js';

const trackSelect = { id: true, nameBg: true, nameEn: true } as const;
type TrackRow = { id: string; nameBg: string; nameEn: string | null };

export const adminTracks = Router();

adminTracks.get('/', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const tracks = await db.track.findMany({
    select: trackSelect,
    orderBy: [{ nameBg: 'asc' }, { id: 'asc' }],
  });
  return res.json({ tracks });
});

adminTracks.post(
  '/',
  async (req, res: Response<unknown, { adminId: string }>) => {
    noInput.parse(req.query);
    const input = trackCreate.parse(req.body);
    const { adminId } = res.locals;
    const track = await db.$transaction(async (tx) => {
      const created = await tx.track.create({
        data: {
          nameBg: input.nameBg,
          nameEn: input.nameEn ?? null,
        },
        select: trackSelect,
      });
      await writeAdminLog(tx, {
        adminId,
        action: 'track.create',
        targetType: 'track',
        targetId: created.id,
        before: null,
        after: created,
      });
      return created;
    });
    return res.status(201).json({ track });
  },
);

adminTracks.patch(
  '/:id',
  async (req, res: Response<unknown, { adminId: string }>) => {
    const { id } = idParams.parse(req.params);
    noInput.parse(req.query);
    const patch = trackPatch.parse(req.body);
    const { adminId } = res.locals;
    const track = await db.$transaction(async (tx) => {
      const previous = await lockTrack(tx, id);
      const updated = await tx.track.update({
        where: { id },
        data: patch,
        select: trackSelect,
      });
      await writeAdminLog(tx, {
        adminId,
        action: 'track.update',
        targetType: 'track',
        targetId: id,
        before: previous,
        after: updated,
      });
      return updated;
    });
    return res.json({ track });
  },
);

adminTracks.delete(
  '/:id',
  requireNoBody,
  async (req, res: Response<unknown, { adminId: string }>) => {
    const { id } = idParams.parse(req.params);
    noInput.parse(req.query);
    const { adminId } = res.locals;
    await db.$transaction(async (tx) => {
      const previous = await lockTrack(tx, id);
      // Pre-lock referencing teams in id order to match moveTeamMember and prevent ON DELETE SET NULL deadlocks.
      const teams = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "Team" WHERE "trackId" = ${id} ORDER BY id COLLATE "C" FOR NO KEY UPDATE`;
      await tx.track.delete({ where: { id } });
      await writeAdminLog(tx, {
        adminId,
        action: 'track.delete',
        targetType: 'track',
        targetId: id,
        before: { ...previous, teamIds: teams.map((team) => team.id) },
        after: null,
      });
    });
    return res.status(204).end();
  },
);

async function lockTrack(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<TrackRow> {
  const [track] = await tx.$queryRaw<TrackRow[]>`
    SELECT id, "nameBg", "nameEn" FROM "Track" WHERE id = ${id} FOR UPDATE`;
  if (!track) {
    throw new AppError(404, 'not_found', 'Track not found.');
  }
  return track;
}
