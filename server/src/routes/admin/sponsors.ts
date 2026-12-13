import { Router, type Response } from 'express';
import type { Sponsor } from '../../generated/prisma/client.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import {
  sponsorCreate,
  sponsorParams,
  sponsorPatch,
  sponsorsQuery,
} from '../../schemas/sponsors.js';
import { writeAdminLog } from '../../services/admin-log.js';

const sponsorSelect = {
  id: true,
  name: true,
  tier: true,
  logoUrl: true,
  websiteUrl: true,
  isVisible: true,
} as const;

export const adminSponsors = Router();

adminSponsors.get('/', requireNoBody, async (req, res) => {
  sponsorsQuery.parse(req.query);
  const sponsors = await db.sponsor.findMany({
    select: sponsorSelect,
    orderBy: [{ tier: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  });
  return res.json({ sponsors });
});

adminSponsors.post(
  '/',
  async (req, res: Response<unknown, { adminId: string }>) => {
    sponsorsQuery.parse(req.query);
    const data = sponsorCreate.parse(req.body);
    const { adminId } = res.locals;
    const sponsor = await db.$transaction(async (tx) => {
      const created = await tx.sponsor.create({ data, select: sponsorSelect });
      await writeAdminLog(tx, {
        adminId,
        action: 'sponsor.create',
        targetType: 'sponsor',
        targetId: created.id,
        before: null,
        after: created,
      });
      return created;
    });
    return res.status(201).json({ sponsor });
  },
);

adminSponsors.patch(
  '/:id',
  async (req, res: Response<unknown, { adminId: string }>) => {
    sponsorsQuery.parse(req.query);
    const { id } = sponsorParams.parse(req.params);
    const patch = sponsorPatch.parse(req.body);
    const { adminId } = res.locals;
    const sponsor = await db.$transaction(async (tx) => {
      const [previous] = await tx.$queryRaw<Sponsor[]>`
        SELECT id, name, tier, "logoUrl", "websiteUrl", "isVisible"
        FROM "Sponsor" WHERE id = ${id} FOR UPDATE`;
      if (!previous) {
        throw new AppError(404, 'not_found', 'Sponsor not found.');
      }
      const updated = await tx.sponsor.update({
        where: { id },
        data: patch,
        select: sponsorSelect,
      });
      await writeAdminLog(tx, {
        adminId,
        action: 'sponsor.update',
        targetType: 'sponsor',
        targetId: id,
        before: previous,
        after: updated,
      });
      return updated;
    });
    return res.json({ sponsor });
  },
);

adminSponsors.delete(
  '/:id',
  requireNoBody,
  async (req, res: Response<unknown, { adminId: string }>) => {
    sponsorsQuery.parse(req.query);
    const { id } = sponsorParams.parse(req.params);
    const { adminId } = res.locals;
    await db.$transaction(async (tx) => {
      const [previous] = await tx.$queryRaw<Sponsor[]>`
        SELECT id, name, tier, "logoUrl", "websiteUrl", "isVisible"
        FROM "Sponsor" WHERE id = ${id} FOR UPDATE`;
      if (!previous) {
        throw new AppError(404, 'not_found', 'Sponsor not found.');
      }
      await tx.sponsor.delete({ where: { id } });
      await writeAdminLog(tx, {
        adminId,
        action: 'sponsor.delete',
        targetType: 'sponsor',
        targetId: id,
        before: previous,
        after: null,
      });
    });
    return res.status(204).end();
  },
);
