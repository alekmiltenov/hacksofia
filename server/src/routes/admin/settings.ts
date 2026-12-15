import { Router, type Response } from 'express';
import { Prisma, type Settings } from '../../generated/prisma/client.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { settingsDefaults, settingsPatch } from '../../schemas/settings.js';
import { writeAdminLog } from '../../services/admin-log.js';
import { noInput } from '../../schemas/fields.js';

const SETTINGS_ID = 1;

export const adminSettings = Router();

adminSettings.get('/', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const row = await db.settings.findUnique({
    where: { id: SETTINGS_ID },
    omit: { id: true },
  });
  return res.json({ settings: row ?? settingsDefaults });
});

adminSettings.patch(
  '/',
  async (req, res: Response<unknown, { adminId: string }>) => {
    noInput.parse(req.query);
    const patch = settingsPatch.parse(req.body);
    const { adminId } = res.locals;
    const settings = await db.$transaction(
      async (tx) => {
        // The singleton may not exist yet, so a row lock alone cannot serialize writes.
        await tx.$executeRaw`LOCK TABLE "Settings" IN SHARE ROW EXCLUSIVE MODE`;
        const where = { id: SETTINGS_ID };
        const omit = { id: true } as const;
        const previous = await tx.settings.findUnique({ where, omit });
        // A patch may hold only one of the two dates, so check the row as it will be saved.
        const { startsAt, endsAt } = { ...previous, ...patch };
        if (startsAt && endsAt && endsAt < startsAt) {
          throw new AppError(
            400,
            'validation_failed',
            'The event cannot end before it starts.',
            { endsAt: 'before_start' },
          );
        }
        const updated = await tx.settings.upsert({
          where,
          create: { id: SETTINGS_ID, ...patch },
          update: patch,
          omit,
        });
        const after = serializeSettings(updated);
        await writeAdminLog(tx, {
          adminId,
          action: 'settings.update',
          targetType: 'settings',
          targetId: String(SETTINGS_ID),
          before: previous ? serializeSettings(previous) : null,
          after,
        });
        return after;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    return res.json({ settings });
  },
);

function serializeSettings(settings: Omit<Settings, 'id'>) {
  return {
    ...settings,
    registrationDeadline: settings.registrationDeadline?.toISOString() ?? null,
    startsAt: settings.startsAt?.toISOString() ?? null,
    endsAt: settings.endsAt?.toISOString() ?? null,
    mentorSelectionOpensAt:
      settings.mentorSelectionOpensAt?.toISOString() ?? null,
    submissionDeadline: settings.submissionDeadline?.toISOString() ?? null,
  };
}
