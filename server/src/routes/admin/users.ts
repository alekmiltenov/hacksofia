import { isDeepStrictEqual } from 'node:util';
import { Router } from 'express';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { lockEmailSignIn } from '../../lib/auth-database.js';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { deleteMagicLinks } from '../../lib/magic-link-record.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import {
  getRole,
  isMasterAdminEmail,
  normalizeEmail,
} from '../../lib/roles.js';
import { adminUserPatch } from '../../schemas/admin-users.js';
import { idParams, noInput } from '../../schemas/fields.js';
import { isProfileComplete } from '../../schemas/profile.js';
import { hideText, writeAdminLog } from '../../services/admin-log.js';
import { deleteAccount } from '../../services/delete-account.js';
import { requireMasterAdmin } from '../../services/require-master-admin.js';
import { lockUser } from '../../services/team-membership.js';
import type { AdminResponse } from '../admin.js';

type UserPatch = z.infer<typeof adminUserPatch>;
type AdminUser = Prisma.UserGetPayload<{ select: typeof userSelect }>;

export const adminUsers = Router();
const userSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  school: true,
  grade: true,
  skills: true,
  github: true,
  bio: true,
  avatar: true,
  tshirtSize: true,
  allergies: true,
  phone: true,
  termsVersion: true,
  termsAcceptedAt: true,
  allergiesConsentAt: true,
  locale: true,
  role: true,
  teamId: true,
  team: { select: { name: true } },
  createdAt: true,
} satisfies Prisma.UserSelect;

adminUsers.get('/', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const users = await db.user.findMany({
    select: userSelect,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  return res.json({ users: users.map(serializeUser) });
});

adminUsers.patch('/:id', async (req, res: AdminResponse) => {
  const { id } = idParams.parse(req.params);
  noInput.parse(req.query);
  const patch = adminUserPatch.parse(req.body);
  const { adminId } = res.locals;
  let user;
  do {
    user = await db.$transaction((tx) => updateUser(tx, id, patch, adminId));
  } while (!user);
  return res.json({ user: serializeUser(user) });
});

adminUsers.delete('/:id', requireNoBody, async (req, res: AdminResponse) => {
  const { id } = idParams.parse(req.params);
  noInput.parse(req.query);
  await deleteAccount({ userId: id, adminId: res.locals.adminId });
  return res.status(204).end();
});

async function updateUser(
  tx: Prisma.TransactionClient,
  id: string,
  patch: UserPatch,
  adminId: string,
) {
  const where = { id };
  const current = patch.email && (await lockEmails(tx, id, patch.email));
  await lockUser(tx, id);
  const previous = await tx.user.findUnique({ where, select: userSelect });
  if (!previous)
    throw new AppError(404, 'not_found', 'This user does not exist.');
  // Retry with the current address if it changed before we obtained the locks.
  if (patch.email && (!current || previous.email !== current.email)) return;

  const isNewEmail = patch.email
    ? await prepareEmailChange(tx, previous, patch.email, adminId)
    : false;
  const updated = await tx.user.update({
    where,
    data: {
      ...patch,
      ...(isNewEmail && { emailVerified: false }),
      ...(patch.allergies === null && { allergiesConsentAt: null }),
    },
    select: userSelect,
  });
  const fields = (Object.keys(patch) as (keyof UserPatch)[]).filter(
    (key) => !isDeepStrictEqual(previous[key], updated[key]),
  );
  const before = Object.fromEntries(fields.map((key) => [key, previous[key]]));
  const after = Object.fromEntries(fields.map((key) => [key, updated[key]]));
  if ('allergies' in before) {
    before.allergies = hideText(previous.allergies);
    after.allergies = hideText(updated.allergies, previous.allergies);
  }
  await writeAdminLog(tx, {
    adminId,
    action: 'user.update',
    targetType: 'user',
    targetId: id,
    before,
    after,
  });
  return updated;
}

async function lockEmails(
  tx: Prisma.TransactionClient,
  id: string,
  email: string,
) {
  const current = await tx.user.findUnique({
    where: { id },
    select: { email: true },
  });
  if (current) {
    // Sorted, so two users swapping addresses lock in the same order (see lockTeam).
    for (const address of [
      ...new Set([normalizeEmail(current.email), email]),
    ].sort()) {
      await lockEmailSignIn(tx, address);
    }
  }
  return current;
}

// Checks the rules and removes the old sign-ins; updateUser saves the address.
// Returns true when the address is a new one.
async function prepareEmailChange(
  tx: Prisma.TransactionClient,
  user: AdminUser,
  email: string,
  adminId: string,
) {
  if (user.role === 'admin') {
    await requireMasterAdmin(
      tx,
      adminId,
      'Only the master admin can change an admin email.',
    );
  }
  if (email === user.email) return false;

  const existing = await tx.user.findFirst({
    where: {
      id: { not: user.id },
      email: { equals: email, mode: 'insensitive' },
    },
    select: { id: true },
  });
  if (existing)
    throw new AppError(409, 'email_taken', 'This email is already in use.');
  if (isMasterAdminEmail(user.email) || isMasterAdminEmail(email)) {
    throw new AppError(
      403,
      'forbidden',
      'The master admin email cannot be changed or assigned.',
    );
  }
  await tx.account.deleteMany({ where: { userId: user.id } });
  await tx.session.deleteMany({ where: { userId: user.id } });
  await deleteMagicLinks(tx, [normalizeEmail(user.email), email]);
  // The new address has an account now, so nothing to wait for.
  await tx.waitingEmail.deleteMany({ where: { email } });
  return true;
}

function serializeUser({ emailVerified, team, ...user }: AdminUser) {
  return {
    ...user,
    role: getRole({ email: user.email, emailVerified, role: user.role }),
    teamName: team?.name ?? null,
    isProfileComplete: isProfileComplete(user),
  };
}
