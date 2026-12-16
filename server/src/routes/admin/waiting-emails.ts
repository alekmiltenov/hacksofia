import { Router } from 'express';
import { db } from '../../lib/db.js';
import { sendRegistrationOpenEmails } from '../../lib/email.js';
import { AppError } from '../../lib/errors.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { noInput } from '../../schemas/fields.js';
import { writeAdminLog } from '../../services/admin-log.js';
import type { AdminResponse } from '../admin.js';

const BATCH_SIZE = 100; // The most Resend takes in one request

export const adminWaitingEmails = Router();

adminWaitingEmails.get('/', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  return res.json({ count: await db.waitingEmail.count() });
});

adminWaitingEmails.post(
  '/send',
  requireNoBody,
  async (req, res: AdminResponse) => {
    noInput.parse(req.query);
    await requireOpenRegistration();

    let sent = 0;
    let people = await getNextBatch();
    while (people.length > 0) {
      const rejected = await sendRegistrationOpenEmails(people);
      const count = people.length - rejected;
      const emails = people.map(({ email }) => email);
      // One batch at a time, so a failure keeps only the people who got no email.
      await db.$transaction(async (tx) => {
        await tx.waitingEmail.deleteMany({ where: { email: { in: emails } } });
        await writeAdminLog(tx, {
          adminId: res.locals.adminId,
          action: 'waiting_emails.send',
          targetType: 'waiting_emails',
          targetId: 'all',
          before: null,
          after: { sent: count, rejected },
        });
      });
      sent += count;
      people = await getNextBatch();
    }
    return res.json({ sent });
  },
);

function getNextBatch() {
  return db.waitingEmail.findMany({
    orderBy: [{ createdAt: 'asc' }, { email: 'asc' }],
    take: BATCH_SIZE,
  });
}

async function requireOpenRegistration() {
  const settings = await db.settings.findUnique({ where: { id: 1 } });
  const deadline = settings?.registrationDeadline;
  if (settings?.signUpsOpen === false || (deadline && deadline <= new Date())) {
    throw new AppError(
      409,
      'sign_ups_not_open',
      'Open registration before telling people about it.',
    );
  }
}
